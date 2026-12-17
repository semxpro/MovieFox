import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";

type SourceInput = {
  label?: string;
  quality?: string | null;
  language?: string;
  url?: string;
  subtitle_url?: string | null;
  subtitle_label?: string | null;
  is_default?: boolean;
  sort?: number;
};

function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70) || "movie";
}

function cleanSources(raw: unknown): Required<SourceInput>[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is SourceInput => Boolean(s && typeof s === "object"))
    .map((s, i) => ({
      label: (s.label || "HD").toString().trim().slice(0, 40),
      quality: s.quality ? s.quality.toString().trim().slice(0, 20) : null,
      language: (s.language || "Original").toString().trim().slice(0, 40),
      url: (s.url || "").toString().trim(),
      subtitle_url: s.subtitle_url ? s.subtitle_url.toString().trim() : null,
      subtitle_label: s.subtitle_label ? s.subtitle_label.toString().trim().slice(0, 60) : null,
      is_default: Boolean(s.is_default),
      sort: typeof s.sort === "number" ? s.sort : i + 1,
    }))
    .filter((s) => /^https?:\/\//i.test(s.url));
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const admin = createAdminSupabase();
  const [{ data: movies, error }, { data: sources }] = await Promise.all([
    admin.from("movies").select("*").order("created_at", { ascending: false }),
    admin.from("movie_sources").select("*").order("sort", { ascending: true }),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ movies: movies ?? [], sources: sources ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const movie = body.movie ?? {};
    const title = (movie.title || "").toString().trim();
    if (!title) return NextResponse.json({ error: "Title is required." }, { status: 400 });

    const admin = createAdminSupabase();
    let slug = slugify((movie.slug || title).toString());
    const { data: existing } = await admin.from("movies").select("id, slug").eq("slug", slug).maybeSingle();
    if (existing) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const payload = {
      slug,
      title,
      description: movie.description?.toString().trim() || null,
      poster_url: movie.poster_url?.toString().trim() || null,
      backdrop_url: movie.backdrop_url?.toString().trim() || null,
      year: movie.year ? Number(movie.year) : null,
      rating: movie.rating !== "" && movie.rating != null ? Number(movie.rating) : null,
      runtime_minutes: movie.runtime_minutes ? Number(movie.runtime_minutes) : null,
      genres: Array.isArray(movie.genres) ? movie.genres.map((g: unknown) => String(g).trim()).filter(Boolean) : [],
      languages: Array.isArray(movie.languages) ? movie.languages.map((g: unknown) => String(g).trim()).filter(Boolean) : [],
      country: movie.country?.toString().trim() || null,
      trailer_url: movie.trailer_url?.toString().trim() || null,
      type: movie.type === "short" ? "short" : "movie",
      featured: Boolean(movie.featured),
      trending: Boolean(movie.trending),
      published: movie.published !== false,
      download_enabled: movie.download_enabled !== false,
    };

    const { data: created, error } = await admin.from("movies").insert(payload).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const sources = cleanSources(body.sources);
    if (sources.length) {
      const rows = sources.map((s) => ({ ...s, movie_id: created.id }));
      const { error: srcErr } = await admin.from("movie_sources").insert(rows);
      if (srcErr) console.error("source insert error", srcErr.message);
    }

    return NextResponse.json({ movie: created });
  } catch (e) {
    console.error("admin movies POST", e);
    return NextResponse.json({ error: "Could not save the movie." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const id = body.movie?.id;
    if (!id) return NextResponse.json({ error: "Movie id is required." }, { status: 400 });
    const movie = body.movie;
    const title = (movie.title || "").toString().trim();
    if (!title) return NextResponse.json({ error: "Title is required." }, { status: 400 });

    const admin = createAdminSupabase();
    const payload = {
      title,
      slug: slugify((movie.slug || title).toString()),
      description: movie.description?.toString().trim() || null,
      poster_url: movie.poster_url?.toString().trim() || null,
      backdrop_url: movie.backdrop_url?.toString().trim() || null,
      year: movie.year ? Number(movie.year) : null,
      rating: movie.rating !== "" && movie.rating != null ? Number(movie.rating) : null,
      runtime_minutes: movie.runtime_minutes ? Number(movie.runtime_minutes) : null,
      genres: Array.isArray(movie.genres) ? movie.genres.map((g: unknown) => String(g).trim()).filter(Boolean) : [],
      languages: Array.isArray(movie.languages) ? movie.languages.map((g: unknown) => String(g).trim()).filter(Boolean) : [],
      country: movie.country?.toString().trim() || null,
      trailer_url: movie.trailer_url?.toString().trim() || null,
      type: movie.type === "short" ? "short" : "movie",
      featured: Boolean(movie.featured),
      trending: Boolean(movie.trending),
      published: movie.published !== false,
      download_enabled: movie.download_enabled !== false,
    };

    const { data: updated, error } = await admin.from("movies").update(payload).eq("id", id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await admin.from("movie_sources").delete().eq("movie_id", id);
    const sources = cleanSources(body.sources);
    if (sources.length) {
      const rows = sources.map((s) => ({ ...s, movie_id: id }));
      const { error: srcErr } = await admin.from("movie_sources").insert(rows);
      if (srcErr) console.error("source insert error", srcErr.message);
    }

    return NextResponse.json({ movie: updated });
  } catch (e) {
    console.error("admin movies PUT", e);
    return NextResponse.json({ error: "Could not update the movie." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Movie id is required." }, { status: 400 });

  const admin = createAdminSupabase();
  const { error } = await admin.from("movies").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
