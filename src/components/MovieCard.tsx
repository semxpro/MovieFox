import Link from "next/link";
import { Star } from "lucide-react";
import type { Movie } from "@/lib/types";

export default function MovieCard({ movie, className = "" }: { movie: Movie; className?: string }) {
  const badge = movie.type === "short" ? "Short" : movie.languages?.[0] || "HD";
  return (
    <Link
      href={`/movie/${movie.slug}`}
      className={`group card-shine relative block overflow-hidden rounded-2xl border border-white/[0.06] bg-ink-800 transition duration-300 hover:-translate-y-1 hover:border-fox-500/40 hover:shadow-[0_18px_40px_-18px_rgba(0,224,122,0.55)] ${className}`}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-ink-700">
        {movie.poster_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={movie.poster_url}
            alt={movie.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-ink-700 to-ink-850 font-display text-2xl font-bold text-white/20">
            {movie.title.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink-950 via-ink-950/50 to-transparent" />
        <span className="absolute right-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-fox-300 backdrop-blur">
          {badge}
        </span>
        {movie.rating ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur">
            <Star className="h-3 w-3 fill-amber-300" />
            {Number(movie.rating).toFixed(1)}
          </span>
        ) : null}
        <span className="absolute bottom-2 left-2 right-2 text-[11px] font-semibold text-white/70">
          {movie.year ?? ""}
          {movie.genres?.[0] ? ` · ${movie.genres[0]}` : ""}
        </span>
      </div>
      <div className="px-2.5 pb-2.5 pt-2">
        <h3 className="line-clamp-1 text-[13px] font-semibold text-white/90 transition group-hover:text-fox-300">
          {movie.title}
        </h3>
      </div>
    </Link>
  );
}
