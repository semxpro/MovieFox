import { createServerSupabase } from "@/lib/supabase/server";
import type { CastRef, Episode, Movie, MovieSource, Season, Series, SubtitleTrack } from "@/lib/types";
import { makeStreamUrl } from "@/lib/stream-token";

type MovieQuery = {
  genre?: string;
  q?: string;
  type?: "movie" | "short";
  trending?: boolean;
  featured?: boolean;
  limit?: number;
  order?: "new" | "rating" | "year";
};

export async function getMovies(opts: MovieQuery = {}): Promise<Movie[]> {
  try {
    const supabase = await createServerSupabase();
    let query = supabase.from("movies").select("*").eq("published", true);

    if (opts.type) query = query.eq("type", opts.type);
    if (opts.trending) query = query.eq("trending", true);
    if (opts.featured) query = query.eq("featured", true);
    if (opts.genre) query = query.contains("genres", [opts.genre]);

    if (opts.q) {
      const term = opts.q.replace(/[%_,()"'\\]/g, " ").replace(/\s+/g, " ").trim();
      if (term) {
        query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
      }
    }

    if (opts.order === "rating") query = query.order("rating", { ascending: false, nullsFirst: false });
    else if (opts.order === "year") query = query.order("year", { ascending: false, nullsFirst: false });
    else query = query.order("created_at", { ascending: false });

    query = query.limit(opts.limit ?? 24);

    const { data, error } = await query;
    if (error) {
      console.error("getMovies error", error.message);
      return [];
    }
    return (data ?? []) as Movie[];
  } catch (e) {
    console.error("getMovies failed", e);
    return [];
  }
}

export async function getMovieBySlug(slug: string): Promise<Movie | null> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("movies").select("*").eq("slug", slug).maybeSingle();
    if (error || !data) return null;
    return data as Movie;
  } catch {
    return null;
  }
}

export async function getMovieSources(movieId: string): Promise<MovieSource[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("movie_sources")
      .select("*")
      .eq("movie_id", movieId)
      .order("is_default", { ascending: false })
      .order("sort", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) return [];
    return (data ?? []) as MovieSource[];
  } catch {
    return [];
  }
}

export async function getMovieSubtitles(movieId: string): Promise<SubtitleTrack[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("subtitles")
      .select("*")
      .eq("movie_id", movieId)
      .order("is_default", { ascending: false })
      .order("sort", { ascending: true });
    if (error) return [];
    return (data ?? []) as SubtitleTrack[];
  } catch {
    return [];
  }
}

export async function getSuggestions(movie: Movie, limit = 8): Promise<Movie[]> {
  try {
    const supabase = await createServerSupabase();
    let query = supabase.from("movies").select("*").eq("published", true).neq("id", movie.id);
    if (movie.genres?.length) query = query.overlaps("genres", movie.genres);
    const { data, error } = await query.order("rating", { ascending: false, nullsFirst: false }).limit(limit);
    if (error) return [];
    const rows = (data ?? []) as Movie[];
    if (rows.length >= 4) return rows;

    const { data: extra } = await supabase
      .from("movies")
      .select("*")
      .eq("published", true)
      .neq("id", movie.id)
      .limit(limit);
    const merged = [...rows, ...((extra ?? []) as Movie[])].filter((m, i, arr) => arr.findIndex((x) => x.id === m.id) === i);
    return merged.slice(0, limit);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Series
// ---------------------------------------------------------------------------

export async function getPublishedSeries(limit = 24): Promise<Series[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("series")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data ?? []) as Series[];
  } catch {
    return [];
  }
}

export async function getSeriesBySlug(slug: string): Promise<Series | null> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("series").select("*").eq("slug", slug).maybeSingle();
    if (error || !data) return null;
    return data as Series;
  } catch {
    return null;
  }
}

export async function getSeriesTree(seriesId: string): Promise<{
  seasons: Season[];
  episodes: Episode[];
  sources: MovieSource[];
  subtitles: SubtitleTrack[];
}> {
  try {
    const supabase = await createServerSupabase();
    const [{ data: seasons }, { data: episodes }] = await Promise.all([
      supabase.from("seasons").select("*").eq("series_id", seriesId).order("season_number", { ascending: true }),
      supabase.from("episodes").select("*").eq("series_id", seriesId).order("episode_number", { ascending: true }),
    ]);
    const eps = (episodes ?? []) as Episode[];
    if (!eps.length) return { seasons: (seasons ?? []) as Season[], episodes: [], sources: [], subtitles: [] };
    const ids = eps.map((e) => e.id);
    const [{ data: sources }, { data: subtitles }] = await Promise.all([
      supabase.from("movie_sources").select("*").in("episode_id", ids).order("is_default", { ascending: false }).order("sort", { ascending: true }),
      supabase.from("subtitles").select("*").in("episode_id", ids).order("is_default", { ascending: false }).order("sort", { ascending: true }),
    ]);
    return {
      seasons: (seasons ?? []) as Season[],
      episodes: eps,
      sources: (sources ?? []) as MovieSource[],
      subtitles: (subtitles ?? []) as SubtitleTrack[],
    };
  } catch {
    return { seasons: [], episodes: [], sources: [], subtitles: [] };
  }
}

export { formatRuntime, movieMeta } from "@/lib/format";


// ---------------------------------------------------------------------------
// Cast, tokenized sources and personalized suggestions
// ---------------------------------------------------------------------------

export async function getTitleCast(mediaType: "movie" | "series", mediaId: string): Promise<CastRef[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("title_cast")
      .select("cast_member_id, character_name, job, sort, cast_members(id, name, profile_path)")
      .eq("media_type", mediaType)
      .eq("media_id", mediaId)
      .order("sort", { ascending: true })
      .limit(20);
    if (error || !data) return [];
    return (data as unknown as { cast_member_id: string; character_name: string | null; job: string | null; cast_members: { id: string; name: string; profile_path: string | null } | null }[])
      .filter((r) => r.cast_members)
      .map((r) => ({ id: r.cast_members!.id, name: r.cast_members!.name, profile_path: r.cast_members!.profile_path, character_name: r.character_name, job: r.job }));
  } catch {
    return [];
  }
}

/** Hide direct storage URLs: every playable URL is a short-lived signed /api/stream/<token> link. */
export function tokenizeSources(sources: MovieSource[], opts: { userId?: string | null; guest?: boolean } = {}): MovieSource[] {
  const uid = opts.userId || undefined;
  const guest = opts.guest ?? !uid;
  return sources.map((s) => ({
    ...s,
    subtitle_url: s.subtitle_url ? makeStreamUrl(s.subtitle_url, { kind: "s", sub: uid || "guest", guest: false }) : s.subtitle_url,
    url: s.url ? makeStreamUrl(s.url, { kind: "v", sub: uid || "guest", guest }) : s.url,
  }));
}

export function tokenizeSubtitles(subtitles: SubtitleTrack[], userId?: string | null): SubtitleTrack[] {
  return subtitles.map((t) => ({ ...t, url: t.url ? makeStreamUrl(t.url, { kind: "s", sub: userId || "guest" }) : t.url }));
}

/**
 * Cheap personalized suggestion engine:
 * weighted DB signals (watch history genres, watchlist, recent search terms) + trending/rating fallback.
 * No external AI API.
 */
export async function getPersonalizedSuggestions(movie: Movie, userId: string | null, limit = 8): Promise<Movie[]> {
  try {
    const supabase = await createServerSupabase();
    const pool = await getMovies({ limit: 60, order: "rating" });
    const candidates = pool.filter((m) => m.id !== movie.id && m.published);
    if (!candidates.length) return [];

    const weights = new Map<string, number>();
    const addGenres = (genres: string[] | null | undefined, w: number) => {
      for (const g of genres ?? []) weights.set(g, (weights.get(g) ?? 0) + w);
    };
    addGenres(movie.genres, 5);

    if (userId) {
      try {
        const [{ data: hist }, { data: list }, { data: searches }] = await Promise.all([
          supabase.from("watch_history").select("updated_at, movies(genres)").eq("user_id", userId).order("updated_at", { ascending: false }).limit(15),
          supabase.from("watchlist").select("movies(genres)").eq("user_id", userId).limit(15),
          supabase.from("search_events").select("query").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
        ]);
        for (const h of hist ?? []) addGenres((h.movies as unknown as { genres?: string[] } | null)?.genres, 4);
        for (const l of list ?? []) addGenres((l.movies as unknown as { genres?: string[] } | null)?.genres, 3);
        const terms = ((searches ?? []) as { query: string }[]).map((s) => s.query.toLowerCase()).filter(Boolean);
        const scored = candidates.map((m) => {
          let score = (m.rating ?? 0) * 0.6 + (m.trending ? 3 : 0) + (m.featured ? 1.5 : 0);
          for (const g of m.genres ?? []) score += (weights.get(g) ?? 0) * 0.9;
          const title = m.title.toLowerCase();
          for (const t of terms) if (title.includes(t) || t.includes(title)) score += 4;
          return { m, score };
        });
        return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.m);
      } catch {
        // fall through to guest ranking
      }
    }

    const scored = candidates.map((m) => {
      let score = (m.rating ?? 0) * 0.6 + (m.trending ? 3 : 0) + (m.featured ? 1.5 : 0);
      for (const g of m.genres ?? []) score += (weights.get(g) ?? 0) * 0.9;
      return { m, score };
    });
    return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.m);
  } catch {
    return [];
  }
}
