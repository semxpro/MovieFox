import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { cleanSources, cleanSubtitles } from "@/lib/admin-payload";
import { saveTitleCast } from "@/lib/tmdb";

function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "movie"
  );
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const admin = createAdminSupabase();
  const [{ data: movies, error }, { data: sources }, { data: subtitles }] = await Promise.all([
    admin.from("movies").select("*").order("created_at", { ascending: false }),
    admin.from("movie_sources").select("*").not("movie_id", "is", null).order("sort", { ascending: true }),
    admin.from("subtitles").select("*").not("movie_id", "is", null).order("sort", { ascending: true }),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ movies: movies ?? [], sources: sources ?? [], subtitles: subtitles ?? [] });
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
    if (existing) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;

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
      download_enabled: false,
      ...(movie.tmdb_id ? { tmdb_id: Number(movie.tmdb_id) } : {}),
      director: movie.director?.toString().trim() || null,
    };

    const { data: created, error } = await admin.from("movies").insert(payload).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const sources = cleanSources(body.sources);
    if (sources.length) {
      const { error: srcErr } = await admin.from("movie_sources").insert(sources.map((s) => ({ ...s, movie_id: created.id })));
      if (srcErr) console.error("source insert error", srcErr.message);
    }
    const subtitles = cleanSubtitles(body.subtitles);
    if (subtitles.length) {
      const { error: subErr } = await admin.from("subtitles").insert(subtitles.map((s) => ({ ...s, movie_id: created.id })));
      if (subErr) console.error("subtitle insert error", subErr.message);
    }
    try {
      await saveTitleCast(admin, "movie", created.id, Array.isArray(body.cast) ? body.cast : [], movie.director ?? null);
    } catch (castErr) {
      console.error("cast save error", castErr);
    }
    if (body.jobId) {
      await admin.from("upload_jobs").update({ status: "saved", title: created.title, analysis: body.analysis ?? null }).eq("id", String(body.jobId));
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
      download_enabled: false,
      ...(movie.tmdb_id ? { tmdb_id: Number(movie.tmdb_id) } : {}),
      director: movie.director?.toString().trim() || null,
    };

    const { data: updated, error } = await admin.from("movies").update(payload).eq("id", id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await admin.from("movie_sources").delete().eq("movie_id", id);
    const sources = cleanSources(body.sources);
    if (sources.length) {
      const { error: srcErr } = await admin.from("movie_sources").insert(sources.map((s) => ({ ...s, movie_id: id })));
      if (srcErr) console.error("source insert error", srcErr.message);
    }
    await admin.from("subtitles").delete().eq("movie_id", id);
    const subtitles = cleanSubtitles(body.subtitles);
    if (subtitles.length) {
      const { error: subErr } = await admin.from("subtitles").insert(subtitles.map((s) => ({ ...s, movie_id: id })));
      if (subErr) console.error("subtitle insert error", subErr.message);
    }
    try {
      await saveTitleCast(admin, "movie", String(id), Array.isArray(body.cast) ? body.cast : [], movie.director ?? null);
    } catch (castErr) {
      console.error("cast save error", castErr);
    }
    if (body.jobId) {
      await admin.from("upload_jobs").update({ status: "saved", title, analysis: body.analysis ?? null }).eq("id", String(body.jobId));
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
