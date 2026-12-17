import { createServerSupabase } from "@/lib/supabase/server";
import type { Movie, MovieSource } from "@/lib/types";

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
    const merged = [...rows, ...((extra ?? []) as Movie[])].filter(
      (m, i, arr) => arr.findIndex((x) => x.id === m.id) === i
    );
    return merged.slice(0, limit);
  } catch {
    return [];
  }
}

export { formatRuntime, movieMeta } from "@/lib/format";
