import Link from "next/link";
import type { Metadata } from "next";
import { getMovies } from "@/lib/data";
import MovieCard from "@/components/MovieCard";

export const metadata: Metadata = { title: "Browse" };
export const dynamic = "force-dynamic";

export default async function BrowsePage() {
  const movies = await getMovies({ limit: 120, order: "rating" });
  const genres = Array.from(new Set(movies.flatMap((m) => m.genres ?? []))).sort();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-6 sm:px-6">
      <div className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Discover</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Browse movies</h1>
        <p className="mt-1 text-sm text-white/50">Handpicked films, shorts and classics.</p>
      </div>

      {genres.length > 0 && (
        <div className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {genres.map((g) => (
            <Link
              key={g}
              href={`/search?genre=${encodeURIComponent(g)}`}
              className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-[13px] font-semibold text-white/70 transition hover:border-fox-500/50 hover:text-fox-300"
            >
              {g}
            </Link>
          ))}
        </div>
      )}

      {movies.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {movies.map((m) => (
            <MovieCard key={m.id} movie={m} />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-white/10 py-20 text-center">
          <p className="font-display text-lg font-bold text-white/70">No movies yet</p>
          <p className="mt-1 text-sm text-white/40">New titles will appear here once they are published.</p>
        </div>
      )}
    </div>
  );
}
