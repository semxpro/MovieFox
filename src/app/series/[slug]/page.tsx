import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSeriesBySlug, getSeriesTree, getTitleCast, tokenizeSources, tokenizeSubtitles } from "@/lib/data";
import { getSessionUser } from "@/lib/supabase/server";
import { getSiteConfig } from "@/lib/site-config";
import SeriesWatch from "@/components/SeriesWatch";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const series = await getSeriesBySlug(slug);
  if (!series) return { title: "Series not found" };
  return { title: series.title, description: series.description ?? `Watch ${series.title} on MovieFox.` };
}

export default async function SeriesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const series = await getSeriesBySlug(slug);
  if (!series || !series.published) notFound();

  const [tree, site, user, cast] = await Promise.all([getSeriesTree(series.id), getSiteConfig(), getSessionUser(), getTitleCast("series", series.id)]);
  const sources = tokenizeSources(tree.sources, { userId: user?.id ?? null });
  const subtitles = tokenizeSubtitles(tree.subtitles, user?.id ?? null);

  return (
    <SeriesWatch
      series={series}
      seasons={tree.seasons}
      episodes={tree.episodes}
      sources={sources}
      subtitles={subtitles}
      cast={cast}
      features={{
        playerScrubPreview: site.features.playerScrubPreview,
        playerScreenLock: site.features.playerScreenLock,
        playerAutoNext: site.features.playerAutoNext,
      }}
    />
  );
}
