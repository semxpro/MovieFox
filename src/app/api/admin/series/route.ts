import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { cleanSources, cleanSubtitles } from "@/lib/admin-payload";
import { saveTitleCast } from "@/lib/tmdb";

type EpisodeInput = {
  episode_number?: number;
  title?: string;
  description?: string | null;
  thumbnail_url?: string | null;
  duration_minutes?: number | string | null;
  air_date?: string | null;
  sources?: unknown;
  subtitles?: unknown;
};

type SeasonInput = {
  season_number?: number;
  title?: string | null;
  episodes?: EpisodeInput[];
};

function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "series"
  );
}

function seriesPayload(s: Record<string, unknown>) {
  return {
    title: (s.title || "").toString().trim(),
    slug: slugify((s.slug || s.title || "series").toString()),
    description: s.description ? String(s.description).trim() : null,
    poster_url: s.poster_url ? String(s.poster_url).trim() : null,
    backdrop_url: s.backdrop_url ? String(s.backdrop_url).trim() : null,
    year: s.year ? Number(s.year) : null,
    rating: s.rating !== "" && s.rating != null ? Number(s.rating) : null,
    genres: Array.isArray(s.genres) ? s.genres.map((g) => String(g).trim()).filter(Boolean) : [],
    languages: Array.isArray(s.languages) ? s.languages.map((g) => String(g).trim()).filter(Boolean) : [],
    country: s.country ? String(s.country).trim() : null,
    featured: Boolean(s.featured),
    trending: Boolean(s.trending),
    published: s.published !== false,
    ...(s.tmdb_id ? { tmdb_id: Number(s.tmdb_id) } : {}),
    director: s.director ? String(s.director).trim() : null,
  };
}

async function replaceTree(admin: ReturnType<typeof createAdminSupabase>, seriesId: string, seasons: SeasonInput[]) {
  await admin.from("seasons").delete().eq("series_id", seriesId);

  for (let si = 0; si < seasons.length; si++) {
    const season = seasons[si];
    const { data: seasonRow, error: seasonErr } = await admin
      .from("seasons")
      .insert({
        series_id: seriesId,
        season_number: Number(season.season_number) || si + 1,
        title: season.title ? String(season.title).trim() : null,
      })
      .select()
      .single();
    if (seasonErr || !seasonRow) {
      console.error("season insert error", seasonErr?.message);
      continue;
    }

    const episodes = Array.isArray(season.episodes) ? season.episodes : [];
    for (let ei = 0; ei < episodes.length; ei++) {
      const ep = episodes[ei];
      const title = (ep.title || "").toString().trim();
      if (!title) continue;
      const { data: epRow, error: epErr } = await admin
        .from("episodes")
        .insert({
          season_id: seasonRow.id,
          series_id: seriesId,
          episode_number: Number(ep.episode_number) || ei + 1,
          title,
          description: ep.description ? String(ep.description).trim() : null,
          thumbnail_url: ep.thumbnail_url ? String(ep.thumbnail_url).trim() : null,
          duration_minutes: ep.duration_minutes ? Number(ep.duration_minutes) : null,
          air_date: ep.air_date ? String(ep.air_date) : null,
        })
        .select()
        .single();
      if (epErr || !epRow) {
        console.error("episode insert error", epErr?.message);
        continue;
      }

      const sources = cleanSources(ep.sources);
      if (sources.length) {
        await admin.from("movie_sources").insert(sources.map((s) => ({ ...s, movie_id: null, episode_id: epRow.id })));
      }
      const subtitles = cleanSubtitles(ep.subtitles);
      if (subtitles.length) {
        await admin.from("subtitles").insert(subtitles.map((s) => ({ ...s, movie_id: null, episode_id: epRow.id })));
      }
    }
  }
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const admin = createAdminSupabase();
  const [{ data: series }, { data: seasons }, { data: episodes }, { data: sources }, { data: subtitles }] = await Promise.all([
    admin.from("series").select("*").order("created_at", { ascending: false }),
    admin.from("seasons").select("*").order("season_number", { ascending: true }),
    admin.from("episodes").select("*").order("episode_number", { ascending: true }),
    admin.from("movie_sources").select("*").not("episode_id", "is", null).order("sort", { ascending: true }),
    admin.from("subtitles").select("*").not("episode_id", "is", null).order("sort", { ascending: true }),
  ]);

  return NextResponse.json({
    series: series ?? [],
    seasons: seasons ?? [],
    episodes: episodes ?? [],
    sources: sources ?? [],
    subtitles: subtitles ?? [],
  });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const raw = (body.series ?? {}) as Record<string, unknown>;
    const payload = seriesPayload(raw);
    if (!payload.title) return NextResponse.json({ error: "Title is required." }, { status: 400 });

    const admin = createAdminSupabase();
    const { data: existing } = await admin.from("series").select("id, slug").eq("slug", payload.slug).maybeSingle();
    if (existing) payload.slug = `${payload.slug}-${Math.random().toString(36).slice(2, 6)}`;

    const { data: created, error } = await admin.from("series").insert(payload).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await replaceTree(admin, created.id, Array.isArray(body.seasons) ? body.seasons : []);
    try {
      await saveTitleCast(admin, "series", created.id, Array.isArray(body.cast) ? body.cast : [], raw.director as string | undefined);
    } catch (castErr) {
      console.error("cast save error", castErr);
    }
    return NextResponse.json({ series: created });
  } catch (e) {
    console.error("admin series POST", e);
    return NextResponse.json({ error: "Could not save the series." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const raw = (body.series ?? {}) as Record<string, unknown>;
    const id = raw.id;
    if (!id) return NextResponse.json({ error: "Series id is required." }, { status: 400 });
    const payload = seriesPayload(raw);
    if (!payload.title) return NextResponse.json({ error: "Title is required." }, { status: 400 });

    const admin = createAdminSupabase();
    const { data: updated, error } = await admin.from("series").update(payload).eq("id", id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await replaceTree(admin, String(id), Array.isArray(body.seasons) ? body.seasons : []);
    try {
      await saveTitleCast(admin, "series", String(id), Array.isArray(body.cast) ? body.cast : [], raw.director as string | undefined);
    } catch (castErr) {
      console.error("cast save error", castErr);
    }
    return NextResponse.json({ series: updated });
  } catch (e) {
    console.error("admin series PUT", e);
    return NextResponse.json({ error: "Could not update the series." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Series id is required." }, { status: 400 });

  const admin = createAdminSupabase();
  const { error } = await admin.from("series").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
