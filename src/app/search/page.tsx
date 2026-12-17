import type { Metadata } from "next";
import Link from "next/link";
import { SearchX, Search } from "lucide-react";
import { getMovies } from "@/lib/data";
import MovieCard from "@/components/MovieCard";

export const metadata: Metadata = { title: "Search" };
export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; genre?: string }>;
}) {
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const genre = (params.genre ?? "").trim();

  const movies = await getMovies({ q: q || undefined, genre: genre || undefined, limit: 60, order: "rating" });
  const all = await getMovies({ limit: 120 });
  const genres = Array.from(new Set(all.flatMap((m) => m.genres ?? []))).sort();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-5 sm:px-6">
      <form action="/search" className="mb-5">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-white/35" />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search movies, genres, years…"
            className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.05] pl-11 pr-28 text-sm outline-none transition focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
          />
          <button
            type="submit"
            className="fox-gradient absolute right-1.5 h-9 rounded-xl px-4 text-sm font-extrabold text-ink-950 transition hover:brightness-110"
          >
            Search
          </button>
        </div>
      </form>

      <div className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        <Link
          href={q ? `/search?q=${encodeURIComponent(q)}` : "/search"}
          className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition ${
            !genre ? "bg-fox-500/15 text-fox-300 ring-1 ring-fox-500/50" : "bg-white/[0.04] text-white/60 ring-1 ring-white/[0.06]"
          }`}
        >
          All
        </Link>
        {genres.map((g) => (
          <Link
            key={g}
            href={`/search?genre=${encodeURIComponent(g)}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition ${
              genre === g ? "bg-fox-500/15 text-fox-300 ring-1 ring-fox-500/50" : "bg-white/[0.04] text-white/60 ring-1 ring-white/[0.06]"
            }`}
          >
            {g}
          </Link>
        ))}
      </div>

      <div className="mb-4 flex items-baseline justify-between">
        <h1 className="font-display text-xl font-bold tracking-tight">
          {q ? `Results for “${q}”` : genre ? `${genre} movies` : "All movies"}
        </h1>
        <span className="text-xs font-semibold text-white/40">{movies.length} titles</span>
      </div>

      {movies.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {movies.map((m) => (
            <MovieCard key={m.id} movie={m} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-white/10 py-20 text-center">
          <SearchX className="h-8 w-8 text-white/25" />
          <p className="mt-3 font-display text-lg font-bold text-white/80">No results found</p>
          <p className="mt-1 max-w-xs text-sm text-white/40">Try another title or remove a filter.</p>
        </div>
      )}
    </div>
  );
}
