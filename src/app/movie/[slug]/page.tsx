import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMovieBySlug, getMovieSources, getMovieSubtitles, getSuggestions } from "@/lib/data";
import { createServerSupabase, getSessionUser } from "@/lib/supabase/server";
import { getSiteConfig } from "@/lib/site-config";
import WatchExperience from "@/components/WatchExperience";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const movie = await getMovieBySlug(slug);
  if (!movie) return { title: "Movie not found" };
  return {
    title: movie.title,
    description: movie.description ?? `Watch ${movie.title} on MovieFox.`,
    openGraph: {
      title: `${movie.title} · MovieFox`,
      description: movie.description ?? undefined,
      images: movie.poster_url ? [movie.poster_url] : undefined,
    },
  };
}

export default async function MoviePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const movie = await getMovieBySlug(slug);
  if (!movie) notFound();

  const [sources, subtitles, suggestions, user, site] = await Promise.all([
    getMovieSources(movie.id),
    getMovieSubtitles(movie.id),
    getSuggestions(movie, 8),
    getSessionUser(),
    getSiteConfig(),
  ]);

  let initialInList = false;
  let initialProgress = 0;

  if (user) {
    try {
      const supabase = await createServerSupabase();
      const [listRes, histRes] = await Promise.all([
        supabase.from("watchlist").select("movie_id").eq("user_id", user.id).eq("movie_id", movie.id).maybeSingle(),
        supabase
          .from("watch_history")
          .select("progress_seconds, duration_seconds")
          .eq("user_id", user.id)
          .eq("movie_id", movie.id)
          .maybeSingle(),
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
      userId={user?.id ?? null}
      initialInList={initialInList}
      initialProgress={initialProgress}
      features={{
        showDownloads: site.features.showDownloads,
        showComments: site.features.showComments,
        playerScrubPreview: site.features.playerScrubPreview,
        playerScreenLock: site.features.playerScreenLock,
        playerAutoNext: site.features.playerAutoNext,
      }}
    />
  );
}
