import Link from "next/link";
import { ChevronRight } from "lucide-react";
import MovieCard from "@/components/MovieCard";
import type { Movie } from "@/lib/types";

export default function MovieRow({
  title,
  movies,
  href,
}: {
  title: string;
  movies: Movie[];
  href?: string;
}) {
  if (!movies.length) return null;
  return (
    <section className="animate-fade-up">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold tracking-tight sm:text-xl">{title}</h2>
        {href && (
          <Link href={href} className="inline-flex items-center gap-0.5 text-xs font-semibold text-white/50 transition hover:text-fox-400">
            All <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {movies.map((m) => (
          <MovieCard key={m.id} movie={m} className="w-[132px] shrink-0 snap-start sm:w-[160px]" />
        ))}
      </div>
    </section>
  );
}
