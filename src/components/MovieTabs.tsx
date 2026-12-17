"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import MovieCard from "@/components/MovieCard";
import type { Movie } from "@/lib/types";

type Group = { label: string; movies: Movie[] };

export default function MovieTabs({ groups }: { groups: Group[] }) {
  const [active, setActive] = useState(groups[0]?.label ?? "");
  const current = groups.find((g) => g.label === active) ?? groups[0];
  if (!current) return null;

  return (
    <section className="animate-fade-up">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold tracking-tight sm:text-xl">Trending Movies</h2>
        <Link href="/browse" className="inline-flex items-center gap-0.5 text-xs font-semibold text-white/50 transition hover:text-fox-400">
          All <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {groups.map((g) => (
          <button
            key={g.label}
            onClick={() => setActive(g.label)}
            className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition ${
              g.label === current.label
                ? "bg-fox-500/15 text-fox-300 ring-1 ring-fox-500/50"
                : "bg-white/[0.04] text-white/60 ring-1 ring-white/[0.06] hover:bg-white/[0.08] hover:text-white/90"
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        {current.movies.map((m) => (
          <MovieCard key={m.id} movie={m} />
        ))}
      </div>
      {current.movies.length === 0 && (
        <p className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-white/40">
          Nothing here yet. Check back soon.
        </p>
      )}
    </section>
  );
}
