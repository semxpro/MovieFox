import type { Metadata } from "next";
import { getMovies } from "@/lib/data";
import MovieCard from "@/components/MovieCard";

export const metadata: Metadata = { title: "Shorts" };
export const dynamic = "force-dynamic";

export default async function ShortsPage() {
  const shorts = await getMovies({ type: "short", limit: 40 });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-6 sm:px-6">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-rose-400">Quick watch</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Shorts</h1>
      <p className="mt-1 text-sm text-white/50">Short films and clips, ready in seconds.</p>

      {shorts.length ? (
        <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {shorts.map((m) => (
            <MovieCard key={m.id} movie={m} />
          ))}
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-white/10 py-20 text-center">
          <p className="font-display text-lg font-bold text-white/80">No shorts yet</p>
          <p className="mt-1 max-w-xs text-sm text-white/40">
            Short films published from the admin panel will show up here.
          </p>
        </div>
      )}
    </div>
  );
}
