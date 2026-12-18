"use client";

import { useEffect, useState } from "react";
import { Bell, BellRing, CalendarDays, Clock } from "lucide-react";
import { createClientSupabase } from "@/lib/supabase/client";

export type ReleaseItem = {
  id: string;
  media_type: string;
  title: string;
  synopsis: string | null;
  poster_url: string | null;
  release_date: string;
};

function countdown(iso: string, now: number) {
  const diff = new Date(iso).getTime() - now;
  if (diff <= 0) return "Released";
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  return `${h}h ${m}m`;
}

export default function CalendarClient({ events, userId, initialReminders }: { events: ReleaseItem[]; userId: string | null; initialReminders: string[] }) {
  const [now, setNow] = useState(() => Date.now());
  const [reminders, setReminders] = useState<Record<string, boolean>>(Object.fromEntries(initialReminders.map((id) => [id, true])));
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  async function toggleReminder(id: string) {
    if (!userId) {
      window.location.href = "/login?next=/calendar";
      return;
    }
    setBusy(id);
    const on = !reminders[id];
    setReminders((p) => ({ ...p, [id]: on })); // optimistic
    const supabase = createClientSupabase();
    if (on) await supabase.from("reminders").insert({ user_id: userId, event_id: id });
    else await supabase.from("reminders").delete().eq("user_id", userId).eq("event_id", id);
    setBusy(null);
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-36 pt-5 sm:px-6">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Coming soon</p>
      <h1 className="mt-1 inline-flex items-center gap-2 font-display text-3xl font-extrabold tracking-tight">
        <CalendarDays className="h-7 w-7 text-fox-400" /> Release Calendar
      </h1>
      <p className="mt-1 text-sm text-white/45">Countdowns for upcoming movies and episodes. Turn on a reminder to keep it on your list.</p>

      {events.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-white/10 py-14 text-center text-sm text-white/35">No upcoming releases on the calendar yet. Check back soon.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {events.map((e) => {
            const date = new Date(e.release_date);
            const past = date.getTime() <= now;
            return (
              <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-ink-850/70 p-3">
                <span className="relative h-[76px] w-[54px] shrink-0 overflow-hidden rounded-xl bg-ink-700">
                  {e.poster_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.poster_url} alt={e.title} loading="lazy" className="h-full w-full object-cover" />
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-fox-400">{e.media_type}</p>
                  <p className="line-clamp-1 font-display text-base font-bold text-white/90">{e.title}</p>
                  {e.synopsis ? <p className="line-clamp-1 text-xs text-white/45">{e.synopsis}</p> : null}
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-white/60">
                    <Clock className="h-3.5 w-3.5 text-fox-300" /> {date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} · {countdown(e.release_date, now)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleReminder(e.id)}
                  disabled={busy === e.id || past}
                  className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold transition active:scale-95 disabled:opacity-40 ${reminders[e.id] ? "bg-fox-500 text-ink-950" : "border border-white/10 bg-white/5 text-white/80 hover:bg-white/10"}`}
                >
                  {reminders[e.id] ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{reminders[e.id] ? "Reminder on" : "Remind me"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
