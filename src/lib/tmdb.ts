import { createAdminSupabase } from "@/lib/supabase/admin";

export type TmdbConfig = {
  apiKey: string;
  readToken: string;
  baseUrl: string;
  imageBaseUrl: string;
  language: string;
  region: string;
  source: "panel" | "env" | "none";
};

export type TmdbCastMember = {
  tmdb_id: number | null;
  name: string;
  character: string;
  profile_path: string | null;
  order: number;
};

export type TmdbAnalysis = {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  overview: string;
  year: string;
  release_date: string;
  rating: string;
  runtime_minutes: string;
  genres: string[];
  languages: string[];
  country: string;
  poster_url: string;
  backdrop_url: string;
  director: string;
  cast: TmdbCastMember[];
  cast_count: number;
  lead_actor: string;
  matched_query: string;
  confidence: number;
  analyzed_at: string;
};

export const TMDB_DEFAULTS = {
  baseUrl: "https://api.themoviedb.org/3",
  imageBaseUrl: "https://image.tmdb.org/t/p/",
  language: "en-US",
  region: "US",
};

export async function getTmdbConfig(): Promise<TmdbConfig> {
  let stored: Record<string, unknown> = {};
  try {
    const admin = createAdminSupabase();
    const { data } = await admin.from("app_settings").select("value").eq("key", "tmdb").maybeSingle();
    if (data?.value && typeof data.value === "object") stored = data.value as Record<string, unknown>;
  } catch {
    // fall back to env
  }
  const pick = (key: string, env: string, fallback = "") => (stored[key] ?? process.env[env] ?? fallback).toString().trim();
  const apiKey = pick("TMDB_API_KEY", "TMDB_API_KEY");
  const readToken = pick("TMDB_READ_ACCESS_TOKEN", "TMDB_READ_ACCESS_TOKEN");
  return {
    apiKey,
    readToken,
    baseUrl: pick("TMDB_BASE_URL", "TMDB_BASE_URL", TMDB_DEFAULTS.baseUrl).replace(/\/+$/, ""),
    imageBaseUrl: pick("TMDB_IMAGE_BASE_URL", "TMDB_IMAGE_BASE_URL", TMDB_DEFAULTS.imageBaseUrl),
    language: pick("TMDB_LANGUAGE", "TMDB_LANGUAGE", TMDB_DEFAULTS.language) || TMDB_DEFAULTS.language,
    region: pick("TMDB_DEFAULT_REGION", "TMDB_DEFAULT_REGION", TMDB_DEFAULTS.region) || TMDB_DEFAULTS.region,
    source: Object.keys(stored).length ? "panel" : apiKey || readToken ? "env" : "none",
  };
}

function imageUrl(cfg: TmdbConfig, path: string | null | undefined, size: "w185" | "w500" | "w780" | "w1280" | "original" = "w780") {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return `${cfg.imageBaseUrl}${size}${path.startsWith("/") ? path : `/${path}`}`;
}

async function tmdbFetch(cfg: TmdbConfig, path: string, params: Record<string, string | number | undefined> = {}) {
  if (!cfg.readToken && !cfg.apiKey) throw new Error("TMDB is not configured. Add the API key or read access token in Admin -> Integrations.");
  const url = new URL(`${cfg.baseUrl}${path}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  });
  if (!cfg.readToken && cfg.apiKey) url.searchParams.set("api_key", cfg.apiKey);
  const res = await fetch(url.toString(), {
    headers: cfg.readToken ? { Authorization: `Bearer ${cfg.readToken}`, Accept: "application/json" } : { Accept: "application/json" },
    next: { revalidate: 600 },
  });
  if (!res.ok) throw new Error(`TMDB request failed (${res.status}).`);
  return res.json();
}

type RawSearch = {
  results?: {
    id: number;
    media_type?: string;
    title?: string;
    name?: string;
    original_title?: string;
    original_name?: string;
    overview?: string;
    release_date?: string;
    first_air_date?: string;
    vote_average?: number;
    poster_path?: string | null;
    backdrop_path?: string | null;
    popularity?: number;
  }[];
};

export type TmdbSearchItem = {
  id: number;
  media_type: "movie" | "tv";
  title: string;
  overview: string;
  year: string;
  rating: string;
  poster_url: string;
  backdrop_url: string;
  popularity: number;
};

export async function searchTmdb(query: string, opts: { mediaType?: "movie" | "tv"; year?: string; limit?: number } = {}): Promise<TmdbSearchItem[]> {
  const cfg = await getTmdbConfig();
  const q = query.trim();
  if (!q) return [];
  const path = opts.mediaType ? `/search/${opts.mediaType}` : "/search/multi";
  const data = (await tmdbFetch(cfg, path, {
    query: q,
    include_adult: "false",
    language: cfg.language,
    region: cfg.region,
    year: opts.mediaType === "movie" && opts.year ? opts.year : undefined,
    first_air_date_year: opts.mediaType === "tv" && opts.year ? opts.year : undefined,
  })) as RawSearch;
  return (data.results ?? [])
    .filter((r) => (r.media_type === "movie" || r.media_type === "tv" || opts.mediaType))
    .map((r) => ({
      id: r.id,
      media_type: (r.media_type === "tv" ? "tv" : "movie") as "movie" | "tv",
      title: r.title || r.name || r.original_title || r.original_name || "Untitled",
      overview: r.overview || "",
      year: (r.release_date || r.first_air_date || "").slice(0, 4),
      rating: r.vote_average ? Number(r.vote_average).toFixed(1) : "",
      poster_url: imageUrl(cfg, r.poster_path, "w500"),
      backdrop_url: imageUrl(cfg, r.backdrop_path, "w1280"),
      popularity: Number(r.popularity ?? 0),
    }))
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, opts.limit ?? 8);
}

function scoreMatch(item: TmdbSearchItem, query: string, year?: string) {
  const a = item.title.toLowerCase();
  const b = query.trim().toLowerCase();
  let score = a === b ? 100 : a.startsWith(b) ? 78 : a.includes(b) ? 62 : 40;
  if (year && item.year === year) score += 20;
  score += Math.min(15, item.popularity / 20);
  return score;
}

export async function getTmdbDetails(mediaType: "movie" | "tv", id: number): Promise<TmdbAnalysis> {
  const cfg = await getTmdbConfig();
  const append = mediaType === "movie" ? "credits,release_dates" : "credits,aggregate_credits,content_ratings";
  const d = (await tmdbFetch(cfg, `/${mediaType}/${id}`, { language: cfg.language, append_to_response: append })) as Record<string, unknown>;

  const title = String(d.title || d.name || d.original_title || d.original_name || "Untitled");
  const date = String(d.release_date || d.first_air_date || "");
  const genresArr = Array.isArray(d.genres) ? (d.genres as { name?: string }[]) : [];
  const langArr = Array.isArray(d.spoken_languages) ? (d.spoken_languages as { english_name?: string; name?: string }[]) : [];
  const countries = Array.isArray(d.production_countries) ? (d.production_countries as { name?: string }[]) : [];

  let runtime = Number(d.runtime ?? 0);
  if (!runtime && Array.isArray(d.episode_run_time) && d.episode_run_time.length) runtime = Number(d.episode_run_time[0] ?? 0);

  type Crew = { name?: string; job?: string; department?: string };
  type CastRaw = { id?: number; name?: string; character?: string; profile_path?: string | null; order?: number; roles?: { character?: string }[] };
  const credits = (d.credits ?? {}) as { crew?: Crew[]; cast?: CastRaw[] };
  const agg = (d.aggregate_credits ?? {}) as { cast?: CastRaw[] };
  const crew = credits.crew ?? [];
  const director = (crew.find((c) => c.job === "Director") ?? { name: "" }).name || "";
  const rawCast = (credits.cast?.length ? credits.cast : agg.cast ?? []).slice(0, 20);
  const cast: TmdbCastMember[] = rawCast.map((c, i) => ({
    tmdb_id: c.id ?? null,
    name: String(c.name || "").trim(),
    character: String(c.character || c.roles?.[0]?.character || "").trim(),
    profile_path: c.profile_path ? imageUrl(cfg, c.profile_path, "w185") : null,
    order: i,
  })).filter((c) => c.name);

  let rating = "";
  if (d.vote_average) rating = Number(d.vote_average).toFixed(1);
  if (mediaType === "tv") {
    const cr = (d.content_ratings ?? {}) as { results?: { iso_3166_1?: string; rating?: string }[] };
    const us = cr.results?.find((r) => r.iso_3166_1 === cfg.region) ?? cr.results?.[0];
    if (us?.rating) rating = `${rating} · ${us.rating}`.trim();
  }

  return {
    tmdb_id: id,
    media_type: mediaType,
    title,
    overview: String(d.overview || ""),
    year: date.slice(0, 4),
    release_date: date,
    rating,
    runtime_minutes: runtime ? String(runtime) : "",
    genres: genresArr.map((g) => g.name || "").filter(Boolean),
    languages: langArr.map((l) => l.english_name || l.name || "").filter(Boolean),
    country: countries[0]?.name || "",
    poster_url: imageUrl(cfg, d.poster_path as string | null, "w500"),
    backdrop_url: imageUrl(cfg, d.backdrop_path as string | null, "w1280"),
    director,
    cast,
    cast_count: cast.length,
    lead_actor: cast[0]?.name || director || "",
    matched_query: title,
    confidence: 0,
    analyzed_at: new Date().toISOString(),
  };
}

/** Auto-analyze: search TMDB, pick the best match, then fetch full metadata (cast, director, runtime, rating, images). */
export async function analyzeTitle(input: { query: string; year?: string; mediaType?: "movie" | "tv" }): Promise<{ analysis: TmdbAnalysis; alternatives: TmdbSearchItem[] } | null> {
  const mediaType = input.mediaType ?? "movie";
  let items = await searchTmdb(input.query, { mediaType: "movie", year: input.year, limit: 8 });
  if (!items.length && mediaType === "tv") items = await searchTmdb(input.query, { mediaType: "tv", year: input.year, limit: 8 });
  if (!items.length) return null;
  const sorted = [...items].sort((a, b) => scoreMatch(b, input.query, input.year) - scoreMatch(a, input.query, input.year));
  const best = sorted[0];
  const analysis = await getTmdbDetails(best.media_type, best.id);
  return {
    analysis: { ...analysis, matched_query: input.query, confidence: Math.min(100, scoreMatch(best, input.query, input.year)) },
    alternatives: sorted.slice(0, 6),
  };
}

/** Save cast + director for a movie or series into cast_members / title_cast. */
export async function saveTitleCast(
  admin: ReturnType<typeof createAdminSupabase>,
  mediaType: "movie" | "series" | "tv",
  mediaId: string,
  cast: TmdbCastMember[] | string[],
  director?: string | null
) {
  const type = mediaType === "tv" ? "series" : mediaType;
  const direct = (director || "").trim();
  const list = (cast || [])
    .map((c, i) =>
      typeof c === "string"
        ? { tmdb_id: null, name: c.trim(), character: "", profile_path: null, order: i }
        : { ...c, name: (c.name || "").trim(), order: c.order ?? i }
    )
    .filter((c) => c.name);
  if (direct && !list.some((c) => c.name.toLowerCase() === direct.toLowerCase())) {
    list.unshift({ tmdb_id: null, name: direct, character: "", profile_path: null, order: -1 });
  }
  if (!list.length) return;

  await admin.from("title_cast").delete().eq("media_type", type).eq("media_id", mediaId);

  const rows: { media_type: string; media_id: string; cast_member_id: string; character_name: string | null; department: string | null; job: string; sort: number }[] = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    let memberId: string | null = null;
    const { data: found } = await admin.from("cast_members").select("id").ilike("name", c.name).limit(1).maybeSingle();
    if (found?.id) memberId = found.id;
    else {
      const { data: created } = await admin
        .from("cast_members")
        .insert({ name: c.name, tmdb_id: c.tmdb_id, profile_path: c.profile_path, role: "actor" })
        .select("id")
        .single();
      memberId = created?.id ?? null;
    }
    if (!memberId) continue;
    const isDirector = direct && c.name.toLowerCase() === direct.toLowerCase();
    rows.push({
      media_type: type,
      media_id: mediaId,
      cast_member_id: memberId,
      character_name: isDirector && !c.character ? "Director" : c.character || null,
      department: isDirector ? "Directing" : "Acting",
      job: isDirector ? "Director" : "Actor",
      sort: c.order ?? i,
    });
  }
  if (rows.length) {
    const uniq = rows.filter((r, i, arr) => arr.findIndex((x) => x.cast_member_id === r.cast_member_id && x.job === r.job) === i);
    await admin.from("title_cast").upsert(uniq, { onConflict: "media_type,media_id,cast_member_id,job" });
  }
}
