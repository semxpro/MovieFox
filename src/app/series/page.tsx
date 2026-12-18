import type { Metadata } from "next";
import Link from "next/link";
import { Star, Tv } from "lucide-react";
import { getPublishedSeries } from "@/lib/data";

export const metadata: Metadata = { title: "Series" };
export const dynamic = "force-dynamic";

export default async function SeriesIndexPage() {
  const series = await getPublishedSeries(60);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-5 sm:px-6">
      <div className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Catalog</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Series</h1>
        <p className="mt-1 text-sm text-white/45">Watch episodes with multi-language audio and subtitles.</p>
      </div>

      {series.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-white/10 py-20 text-center">
          <Tv className="h-8 w-8 text-white/25" />
          <p className="mt-3 font-display text-lg font-bold text-white/80">No series yet</p>
          <p className="mt-1 text-sm text-white/40">Series added in the Admin Panel will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {series.map((s) => (
            <Link
              key={s.id}
              href={`/series/${s.slug}`}
              className="group block overflow-hidden rounded-2xl border border-white/[0.06] bg-ink-800 transition hover:-translate-y-1 hover:border-fox-500/40"
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden bg-ink-700">
                {s.poster_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.poster_url} alt={s.title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-ink-700 to-ink-850 font-display text-2xl font-bold text-white/20">
                    {s.title.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink-950 via-ink-950/50 to-transparent" />
                {s.rating ? (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur">
                    <Star className="h-3 w-3 fill-amber-300" /> {Number(s.rating).toFixed(1)}
                  </span>
                ) : null}
                <span className="absolute right-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-fox-300 backdrop-blur">
                  Series
                </span>
              </div>
              <div className="px-2.5 pb-2.5 pt-2">
                <h3 className="line-clamp-1 text-[13px] font-semibold text-white/90 transition group-hover:text-fox-300">{s.title}</h3>
                <p className="mt-0.5 text-[11px] text-white/40">{[s.year, s.genres?.[0]].filter(Boolean).join(" · ")}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
