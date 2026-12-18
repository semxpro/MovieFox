import type { Metadata } from "next";
import Link from "next/link";
import { Crown, Timer, Trophy } from "lucide-react";
import { createServerSupabase, getSessionUser } from "@/lib/supabase/server";
import { resolvePreset } from "@/lib/avatars";

export const metadata: Metadata = { title: "Most Watched Leaderboard" };
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  avatar_logo: string | null;
  watch_seconds: number;
  completed_count: number;
};

function hours(sec: number) {
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))} min`;
  return `${(sec / 3600).toFixed(1)} h`;
}

export default async function LeaderboardPage() {
  const user = await getSessionUser();
  const supabase = await createServerSupabase();

  if (!user) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 pb-36 pt-16 text-center sm:px-6">
        <span className="grid h-16 w-16 place-items-center rounded-3xl bg-amber-400/15 text-amber-300">
          <Trophy className="h-8 w-8" />
        </span>
        <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight">Most Watched Leaderboard</h1>
        <p className="mt-3 text-sm text-white/50">This leaderboard is for members only. Log in to see the top watchers and your own rank.</p>
        <Link href="/login?next=/me/leaderboard" className="fox-gradient mt-6 inline-flex h-11 items-center rounded-full px-6 text-sm font-extrabold text-ink-950 transition hover:brightness-110 active:scale-95">
          Log in to view
        </Link>
      </div>
    );
  }

  const { data } = await supabase.from("leaderboard_view").select("*").order("watch_seconds", { ascending: false }).limit(50);
  const rows = (data ?? []) as Row[];
  const myIndex = rows.findIndex((r) => r.id === user.id);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-36 pt-5 sm:px-6">
      <div className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">Community</p>
        <h1 className="mt-1 inline-flex items-center gap-2 font-display text-3xl font-extrabold tracking-tight">
          <Trophy className="h-7 w-7 text-amber-300" /> Most Watched
        </h1>
        <p className="mt-1 text-sm text-white/45">Ranked by total watch time and completed titles across all devices.</p>
      </div>

      {myIndex >= 0 && (
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-fox-500/30 bg-fox-500/10 px-4 py-3 text-sm font-semibold text-fox-200">
          <span>Your rank: #{myIndex + 1}</span>
          <span>{hours(rows[myIndex].watch_seconds)} watched</span>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/10 py-12 text-center text-sm text-white/35">No watch time recorded yet. Start watching to enter the leaderboard.</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r, i) => {
            const preset = resolvePreset(r.avatar_logo);
            const isMe = r.id === user.id;
            return (
              <li key={r.id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${isMe ? "border-fox-500/40 bg-fox-500/10" : "border-white/[0.06] bg-ink-850/70"}`}>
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-extrabold ${i === 0 ? "bg-amber-300 text-amber-950" : i === 1 ? "bg-slate-300 text-slate-900" : i === 2 ? "bg-orange-400 text-orange-950" : "bg-white/10 text-white/60"}`}>
                  {i === 0 ? <Crown className="h-4 w-4" /> : i + 1}
                </span>
                <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl text-lg" style={!r.avatar_url ? { background: `linear-gradient(135deg, ${preset.from}, ${preset.to})` } : undefined}>
                  {r.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.avatar_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    preset.emoji
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-sm font-bold text-white/90">{r.display_name || r.username}{isMe ? " (you)" : ""}</p>
                  <p className="line-clamp-1 text-[11px] text-white/40">@{r.username} · {Number(r.completed_count)} completed</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold tabular-nums text-white/75">
                  <Timer className="h-3.5 w-3.5 text-fox-300" /> {hours(Number(r.watch_seconds))}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
