import Link from "next/link";
import { getMovies, getPublishedSeries } from "@/lib/data";
import { getSiteConfig } from "@/lib/site-config";
import HeroSlider from "@/components/HeroSlider";
import MovieTabs from "@/components/MovieTabs";
import MovieRow from "@/components/MovieRow";
import PromoBanners, { GenreLinks } from "@/components/PromoBanners";
import type { Movie } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [featured, trending, newest, classics, topRated, series, site] = await Promise.all([
    getMovies({ featured: true, limit: 6 }),
    getMovies({ trending: true, limit: 12 }),
    getMovies({ order: "year", limit: 12 }),
    getMovies({ genre: "Classic", limit: 12 }),
    getMovies({ order: "rating", limit: 12 }),
    getPublishedSeries(10),
    getSiteConfig(),
  ]);

  const hero = (featured.length ? featured : trending).slice(0, 5);
  const genres = Array.from(new Set([...trending, ...topRated].flatMap((m) => m.genres ?? []))).sort();

  const tabs = [
    { label: "Trending", movies: trending },
    { label: "New Releases", movies: newest },
    { label: "Classics", movies: classics },
    { label: "Top Rated", movies: topRated },
  ].filter((g) => g.movies.length > 0);

  return (
    <div className="pb-36">
      {site.features.showHero && <HeroSlider movies={hero} />}

      <div className="mx-auto mt-6 w-full max-w-6xl space-y-8 px-4 sm:px-6">
        {site.features.showPromoBanners && <PromoBanners />}

        {tabs.length > 0 && <MovieTabs groups={tabs} />}

        <MovieRow title="Recommended for you" movies={topRated} href="/browse" />

        <GenreLinks genres={genres} />

        {site.features.showSeries && series.length > 0 && (
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold tracking-tight sm:text-xl">Series &amp; episodes</h2>
              <Link href="/series" className="text-xs font-semibold text-white/50 hover:text-fox-400">
                All series
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {series.slice(0, 6).map((s) => (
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
                    <span className="absolute right-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-fox-300 backdrop-blur">
                      Series
                    </span>
                  </div>
                  <div className="px-2.5 pb-2.5 pt-2">
                    <h3 className="line-clamp-1 text-[13px] font-semibold text-white/90 transition group-hover:text-fox-300">{s.title}</h3>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <MovieRow title="Timeless classics" movies={classics as Movie[]} href="/search?genre=Classic" />

        <section className="glass flex flex-col items-start gap-3 rounded-3xl p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold">Watch anywhere, on any screen</h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-white/60">
              {site.siteName} works on phones, tablets and desktops. Swipe, scroll and tap with the custom player built for touch.
            </p>
          </div>
          <Link
            href="/browse"
            className="fox-gradient inline-flex h-11 shrink-0 items-center rounded-full px-6 text-sm font-extrabold text-ink-950 transition hover:brightness-110"
          >
            Start watching
          </Link>
        </section>
      </div>
    </div>
  );
}
