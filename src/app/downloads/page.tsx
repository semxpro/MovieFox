import type { Metadata } from "next";
import Link from "next/link";
import { Download, Play } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Movie } from "@/lib/types";

export const metadata: Metadata = { title: "Downloads" };
export const dynamic = "force-dynamic";

export default async function DownloadsPage() {
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("movies")
    .select("*")
    .eq("published", true)
    .eq("download_enabled", true)
    .order("created_at", { ascending: false })
    .limit(60);

  const movies = (data ?? []) as Movie[];

  const sourceMap: Record<string, { url: string; label: string }> = {};
  if (movies.length) {
    const { data: sources } = await supabase
      .from("movie_sources")
      .select("movie_id, url, label, is_default, sort")
      .in("movie_id", movies.map((m) => m.id))
      .order("is_default", { ascending: false })
      .order("sort", { ascending: true });
    for (const s of sources ?? []) {
      if (!sourceMap[s.movie_id]) sourceMap[s.movie_id] = { url: s.url, label: s.label };
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-36 pt-6 sm:px-6">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Offline</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Downloads</h1>
      <p className="mt-1 text-sm text-white/50">Save a copy to watch later without a connection.</p>

      <div className="mt-6 space-y-3">
        {movies.map((m) => {
          const src = sourceMap[m.id];
          return (
            <div
              key={m.id}
              className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-ink-850/70 p-2.5 pr-4"
            >
              <Link href={`/movie/${m.slug}`} className="relative h-[74px] w-[52px] shrink-0 overflow-hidden rounded-xl bg-ink-700">
                {m.poster_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.poster_url} alt={m.title} className="h-full w-full object-cover" />
                ) : null}
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/movie/${m.slug}`} className="line-clamp-1 font-semibold text-white/90 hover:text-fox-300">
                  {m.title}
                </Link>
                <p className="mt-0.5 line-clamp-1 text-xs text-white/45">
                  {[m.year, m.genres?.[0], src?.label].filter(Boolean).join(" · ")}
                </p>
                {src ? (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-fox-500/15 px-3 py-1 text-[11px] font-bold text-fox-300 transition hover:bg-fox-500/25"
                  >
                    <Download className="h-3.5 w-3.5" /> Download {src.label}
                  </a>
                ) : (
                  <span className="mt-2 inline-block text-[11px] text-white/35">No file available</span>
                )}
              </div>
              <Link
                href={`/movie/${m.slug}`}
                aria-label={`Play ${m.title}`}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5 text-white/80 transition hover:border-fox-500/50 hover:text-fox-300"
              >
                <Play className="h-4 w-4 fill-current" />
              </Link>
            </div>
          );
        })}
        {movies.length === 0 && (
          <div className="rounded-3xl border border-dashed border-white/10 py-16 text-center text-sm text-white/40">
            Nothing available for download yet.
          </div>
        )}
      </div>
    </div>
  );
}
