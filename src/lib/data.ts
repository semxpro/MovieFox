import { createServerSupabase } from "@/lib/supabase/server";
import type { Episode, Movie, MovieSource, Season, Series, SubtitleTrack } from "@/lib/types";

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
