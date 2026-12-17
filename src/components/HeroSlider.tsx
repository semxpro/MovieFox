"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Play, Star, Info } from "lucide-react";
import type { Movie } from "@/lib/types";

export default function HeroSlider({ movies }: { movies: Movie[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (movies.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % movies.length), 6500);
    return () => clearInterval(t);
  }, [movies.length]);

  if (!movies.length) return null;
  const active = movies[index];

  return (
    <section className="relative mx-4 mt-4 overflow-hidden rounded-[28px] border border-white/10 shadow-[0_30px_80px_-40px_rgba(0,224,122,0.45)] sm:mx-6 lg:mx-auto lg:max-w-6xl">
      <div className="relative h-[430px] w-full sm:h-[480px]">
        {movies.map((m, i) => (
          <div
            key={m.id}
            className={`absolute inset-0 transition-opacity duration-[900ms] ${i === index ? "opacity-100" : "opacity-0"}`}
          >
            {m.backdrop_url || m.poster_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={(m.backdrop_url || m.poster_url) as string}
                alt={m.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-ink-700 to-ink-900" />
            )}
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/55 to-ink-950/10" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950/80 via-transparent to-transparent" />

        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-5 sm:p-8">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-fox-300">
            <span className="inline-flex h-1.5 w-1.5 rounded-full bg-fox-400" />
            Featured on MovieFox
          </div>
          <h1 className="max-w-2xl font-display text-3xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-5xl">
            {active.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/70">
            {active.rating ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-amber-300">
                <Star className="h-3.5 w-3.5 fill-amber-300" /> {Number(active.rating).toFixed(1)}
              </span>
            ) : null}
            {active.year ? <span className="rounded-full bg-white/10 px-2.5 py-1">{active.year}</span> : null}
            {(active.genres ?? []).slice(0, 3).map((g) => (
              <span key={g} className="rounded-full bg-white/10 px-2.5 py-1">
                {g}
              </span>
            ))}
          </div>
          <p className="line-clamp-2 max-w-xl text-sm leading-relaxed text-white/70">{active.description}</p>

          <div className="mt-1 flex flex-wrap items-center gap-3">
            <Link
              href={`/movie/${active.slug}`}
              className="fox-gradient inline-flex h-12 items-center gap-2 rounded-full px-7 text-sm font-extrabold text-ink-950 shadow-[0_12px_30px_-10px_rgba(0,224,122,0.8)] transition hover:brightness-110 active:scale-95"
            >
              <Play className="h-4 w-4 fill-ink-950" /> Watch now
            </Link>
            <Link
              href={`/movie/${active.slug}`}
              className="glass inline-flex h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white/90 transition hover:bg-white/10"
            >
              <Info className="h-4 w-4" /> Details
            </Link>
          </div>

          {movies.length > 1 && (
            <div className="mt-2 flex items-center gap-1.5">
              {movies.map((m, i) => (
                <button
                  key={m.id}
                  aria-label={`Show ${m.title}`}
                  onClick={() => setIndex(i)}
                  className={`h-1.5 rounded-full transition-all ${i === index ? "w-7 bg-fox-400" : "w-2.5 bg-white/25 hover:bg-white/50"}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
