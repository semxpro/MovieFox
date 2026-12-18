import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getMovieBySlug,
  getMovieSources,
  getMovieSubtitles,
  getPersonalizedSuggestions,
  getTitleCast,
  tokenizeSources,
  tokenizeSubtitles,
} from "@/lib/data";
import { createServerSupabase, getSessionUser } from "@/lib/supabase/server";
import { getSiteConfig } from "@/lib/site-config";
import WatchExperience from "@/components/WatchExperience";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const movie = await getMovieBySlug(slug);
  if (!movie) return { title: "Movie not found" };
  const title = movie.title;
  const description = movie.description ?? `Watch ${movie.title} on MovieFox.`;
  const image = movie.backdrop_url || movie.poster_url || undefined;
  return {
    title,
    description,
    alternates: { canonical: `/watch/${movie.slug}` },
    openGraph: {
      title: `${title}${movie.year ? ` (${movie.year})` : ""}${movie.rating ? ` · ★ ${Number(movie.rating).toFixed(1)}` : ""} · MovieFox`,
      description,
      url: `/watch/${movie.slug}`,
      type: "video.movie",
      images: image ? [{ url: image, width: 1280, height: 720, alt: title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · MovieFox`,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function MoviePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const movie = await getMovieBySlug(slug);
  if (!movie) notFound();

  const user = await getSessionUser();
  const [rawSources, rawSubtitles, suggestions, cast, site] = await Promise.all([
    getMovieSources(movie.id),
    getMovieSubtitles(movie.id),
    getPersonalizedSuggestions(movie, user?.id ?? null, 8),
    getTitleCast("movie", movie.id),
    getSiteConfig(),
  ]);

  // All URLs given to the browser are short-lived signed /api/stream links (never Filebase / gateway URLs).
  const sources = tokenizeSources(rawSources, { userId: user?.id ?? null });
  const subtitles = tokenizeSubtitles(rawSubtitles, user?.id ?? null);

  let initialInList = false;
  let initialProgress = 0;

  if (user) {
    try {
      const supabase = await createServerSupabase();
      const [listRes, histRes] = await Promise.all([
        supabase.from("watchlist").select("movie_id").eq("user_id", user.id).eq("movie_id", movie.id).maybeSingle(),
        supabase.from("watch_history").select("progress_seconds, duration_seconds").eq("user_id", user.id).eq("movie_id", movie.id).maybeSingle(),
      ]);
      initialInList = Boolean(listRes.data);
      const p = Number(histRes.data?.progress_seconds ?? 0);
      const d = Number(histRes.data?.duration_seconds ?? 0);
      if (p > 15 && (!d || p < d - 20)) initialProgress = p;
    } catch {
      // ignore
    }
  }

  return (
    <WatchExperience
      movie={movie}
      sources={sources}
      subtitles={subtitles}
      suggestions={suggestions}
      cast={cast}
      userId={user?.id ?? null}
      initialInList={initialInList}
      initialProgress={initialProgress}
      features={{
        showComments: site.features.showComments,
        playerScrubPreview: site.features.playerScrubPreview,
        playerScreenLock: site.features.playerScreenLock,
        playerAutoNext: site.features.playerAutoNext,
      }}
    />
  );
}
