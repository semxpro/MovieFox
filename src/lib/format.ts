import type { Movie } from "@/lib/types";

export function formatRuntime(minutes?: number | null) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function movieMeta(movie: Movie) {
  return [movie.year ? String(movie.year) : null, (movie.genres ?? [])[0] ?? null, formatRuntime(movie.runtime_minutes)]
    .filter(Boolean)
    .join(" · ");
}
