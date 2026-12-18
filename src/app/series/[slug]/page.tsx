import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSeriesBySlug, getSeriesTree } from "@/lib/data";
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

  const [tree, site] = await Promise.all([getSeriesTree(series.id), getSiteConfig()]);

  return (
    <SeriesWatch
      series={series}
      seasons={tree.seasons}
      episodes={tree.episodes}
      sources={tree.sources}
      subtitles={tree.subtitles}
      features={{
        playerScrubPreview: site.features.playerScrubPreview,
        playerScreenLock: site.features.playerScreenLock,
        playerAutoNext: site.features.playerAutoNext,
      }}
    />
  );
}
