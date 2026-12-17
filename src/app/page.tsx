import { getMovies } from "@/lib/data";
import HeroSlider from "@/components/HeroSlider";
import MovieTabs from "@/components/MovieTabs";
import MovieRow from "@/components/MovieRow";
import PromoBanners, { GenreLinks } from "@/components/PromoBanners";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [featured, trending, newest, classics, topRated] = await Promise.all([
    getMovies({ featured: true, limit: 6 }),
    getMovies({ trending: true, limit: 12 }),
    getMovies({ order: "year", limit: 12 }),
    getMovies({ genre: "Classic", limit: 12 }),
    getMovies({ order: "rating", limit: 12 }),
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
      <HeroSlider movies={hero} />

      <div className="mx-auto mt-6 w-full max-w-6xl space-y-8 px-4 sm:px-6">
        <PromoBanners />

        {tabs.length > 0 && <MovieTabs groups={tabs} />}

        <MovieRow title="Recommended for you" movies={topRated} href="/browse" />

        <GenreLinks genres={genres} />

        <MovieRow title="Timeless classics" movies={classics} href="/search?genre=Classic" />

        <section className="glass flex flex-col items-start gap-3 rounded-3xl p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold">Watch anywhere, on any screen</h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-white/60">
              MovieFox works on phones, tablets and desktops. Swipe, scroll and tap with the custom player built for
              touch.
            </p>
          </div>
          <a
            href="/browse"
            className="fox-gradient inline-flex h-11 shrink-0 items-center rounded-full px-6 text-sm font-extrabold text-ink-950 transition hover:brightness-110"
          >
            Start watching
          </a>
        </section>
      </div>
    </div>
  );
}
