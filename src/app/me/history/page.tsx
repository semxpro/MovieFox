import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Play } from "lucide-react";
import { createServerSupabase, getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Watch History" };
export const dynamic = "force-dynamic";

type Row = {
  progress_seconds: number;
  duration_seconds: number;
  updated_at: string;
  movies: { slug: string; title: string; poster_url: string | null; year: number | null; genres: string[] | null } | null;
};

export default async function HistoryPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/me/history");

  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("watch_history")
    .select("progress_seconds, duration_seconds, updated_at, movies(slug, title, poster_url, year, genres)")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(60);

  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.movies);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-36 pt-5 sm:px-6">
      <div className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Continue watching</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Watch History</h1>
      </div>

      {rows.length ? (
        <div className="space-y-3">
          {rows.map((r) => {
            const m = r.movies!;
            const duration = Number(r.duration_seconds ?? 0);
            const progress = Number(r.progress_seconds ?? 0);
            const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;
            const finished = duration > 0 && progress >= duration - 20;
            return (
              <Link
                key={m.slug}
                href={`/movie/${m.slug}`}
                className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-ink-850/70 p-2.5 pr-4 transition hover:border-fox-500/40"
              >
                <span className="relative h-[74px] w-[120px] shrink-0 overflow-hidden rounded-xl bg-ink-700">
                  {m.poster_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.poster_url} alt={m.title} className="h-full w-full object-cover" />
                  ) : null}
                  <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                    <span className="block h-full bg-fox-400" style={{ width: `${pct}%` }} />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-semibold text-white/90">{m.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-white/45">
                    {[m.year, (m.genres ?? [])[0]].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-1 text-[11px] font-semibold text-fox-300">
                    {finished ? "Finished · Watch again" : pct > 0 ? `${Math.round(pct)}% watched · Continue` : "Start watching"}
                  </p>
                </div>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5 text-white/80">
                  <Play className="h-4 w-4 fill-current" />
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-white/10 py-20 text-center">
          <p className="font-display text-lg font-bold text-white/75">Nothing watched yet</p>
          <p className="mt-1 text-sm text-white/40">Start a film and it will appear here.</p>
        </div>
      )}
    </div>
  );
}
