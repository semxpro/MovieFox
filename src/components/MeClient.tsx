"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ChevronRight,
  Crown,
  Gift,
  History,
  ListPlus,
  LogIn,
  LogOut,
  MessageCircle,
  Settings,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Upload,
  User as UserIcon,
  Loader2,
  CalendarDays,
} from "lucide-react";
import { createClientSupabase } from "@/lib/supabase/client";
import { PRESET_AVATARS, resolvePreset } from "@/lib/avatars";

type HistoryItem = {
  slug: string;
  title: string;
  poster_url: string | null;
  year: number | null;
  type: string;
  progress: number;
  duration: number;
};

type MeUser = {
  id: string;
  email: string;
  username: string;
  displayName: string;
  points: number;
  isAdmin: boolean;
  avatarUrl: string;
  avatarLogo: string;
} | null;

export default function MeClient({
  user,
  history,
  listCount,
  commentCount,
  claimedToday,
}: {
  user: MeUser;
  history: HistoryItem[];
  listCount: number;
  commentCount: number;
  claimedToday: boolean;
}) {
  const router = useRouter();
  const [points, setPoints] = useState(user?.points ?? 0);
  const [claimed, setClaimed] = useState(claimedToday);
  const [busy, setBusy] = useState(false);
  const [rewardMsg, setRewardMsg] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? "");
  const [avatarLogo, setAvatarLogo] = useState(user?.avatarLogo || "fox");
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const preset = resolvePreset(avatarLogo);

  async function claimReward() {
    if (!user || busy) return;
    setBusy(true);
    setRewardMsg("");
    const supabase = createClientSupabase();
    const { data, error } = await supabase.rpc("claim_daily_reward");
    const res = data as { ok?: boolean; points?: number; total?: number; error?: string } | null;
    if (error) setRewardMsg("Could not claim the reward. Please try again.");
    else if (res?.ok) {
      setPoints(Number(res.total ?? points + (res.points ?? 10)));
      setClaimed(true);
      setRewardMsg(`You earned ${res.points ?? 10} points today.`);
    } else if (res?.error === "already_claimed") {
      setClaimed(true);
      setRewardMsg("You already claimed today's reward. Come back tomorrow.");
    } else if (res?.error === "not_authenticated") router.push("/login?next=/me");
    else setRewardMsg("Could not claim the reward. Please try again.");
    setBusy(false);
  }

  async function signOut() {
    const supabase = createClientSupabase();
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  }

  async function choosePreset(id: string) {
    if (!user || avatarBusy) return;
    setAvatarLogo(id); // optimistic: instant switch
    setAvatarUrl("");
    setAvatarBusy(true);
    setAvatarMsg("");
    const supabase = createClientSupabase();
    const { error } = await supabase.from("profiles").update({ avatar_logo: id, avatar_url: null }).eq("id", user.id);
    if (error) setAvatarMsg("Could not save the logo. Please try again.");
    setAvatarBusy(false);
  }

  async function uploadAvatar(file: File) {
    if (!user || avatarBusy) return;
    if (!file.type.startsWith("image/")) {
      setAvatarMsg("Choose an image file (PNG, JPG, WebP or GIF).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarMsg("Image must be 2 MB or smaller.");
      return;
    }
    setAvatarBusy(true);
    setAvatarMsg("Uploading to Supabase Storage…");
    const supabase = createClientSupabase();
    const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    // Custom avatars go ONLY to Supabase Storage bucket "avatars" (never to Filebase S3).
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("avatars").upload(path, file, { cacheControl: "3600", upsert: true, contentType: file.type });
    if (upErr) {
      setAvatarMsg(`Upload failed: ${upErr.message}`);
      setAvatarBusy(false);
      return;
    }
    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    const publicUrl = pub.publicUrl;
    const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id);
    if (dbErr) setAvatarMsg("Uploaded, but could not save the profile. Try again.");
    else {
      setAvatarUrl(publicUrl);
      setAvatarMsg("Custom logo saved.");
    }
    setAvatarBusy(false);
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-36 pt-5 sm:px-6">
      {/* Account header */}
      <section className="glass rounded-3xl p-5">
        {user ? (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <button type="button" onClick={() => setAvatarOpen((v) => !v)} aria-label="Change account logo" className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-white/10 active:scale-95 transition">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt="Account logo" className="h-full w-full object-cover" />
                ) : (
                  <span className="grid h-full w-full place-items-center text-2xl" style={{ background: `linear-gradient(135deg, ${preset.from}, ${preset.to})` }}>
                    {preset.emoji}
                  </span>
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-1 font-display text-xl font-bold">{user.displayName}</p>
                <p className="line-clamp-1 text-sm text-white/50">@{user.username}</p>
                <p className="line-clamp-1 text-xs text-white/35">{user.email}</p>
              </div>
              <button onClick={signOut} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-bold text-white/75 transition hover:border-rose-400/40 hover:text-rose-300 active:scale-95">
                <LogOut className="h-3.5 w-3.5" /> Log out
              </button>
            </div>

            <div>
              <button type="button" onClick={() => setAvatarOpen((v) => !v)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-bold text-white/75 transition hover:bg-white/10">
                <Sparkles className="h-3.5 w-3.5 text-fox-300" /> Change logo / avatar
              </button>
            </div>

            {avatarOpen && (
              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/40">Built-in logos · one tap to switch</p>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {PRESET_AVATARS.map((a) => {
                    const active = !avatarUrl && avatarLogo === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => void choosePreset(a.id)}
                        aria-label={`Use ${a.label} logo`}
                        aria-pressed={active}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 transition active:scale-95 ${active ? "border-fox-500/70 bg-fox-500/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"}`}
                      >
                        <span className="grid h-11 w-11 place-items-center rounded-xl text-xl" style={{ background: `linear-gradient(135deg, ${a.from}, ${a.to})` }}>
                          {a.emoji}
                        </span>
                        <span className={`text-[10px] font-bold ${active ? "text-fox-300" : "text-white/55"}`}>{a.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <p className="text-[11px] text-white/45">Custom upload goes to Supabase Storage (never Filebase). Max 2 MB.</p>
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={avatarBusy} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-fox-500 px-3.5 text-xs font-extrabold text-ink-950 transition hover:brightness-110 active:scale-95 disabled:opacity-50">
                    {avatarBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = "";
                      if (f) void uploadAvatar(f);
                    }}
                  />
                </div>
                {avatarMsg && <p className="mt-2 text-[11px] font-semibold text-fox-300">{avatarMsg}</p>}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-white/70">
                <UserIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-xl font-bold">Log in to your account</p>
                <p className="text-xs text-white/45">Track your history, list and rewards.</p>
              </div>
            </div>
            <Link href="/login?next=/me" prefetch className="fox-gradient flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110 active:scale-[0.98]">
              <LogIn className="h-4 w-4" /> Log in
            </Link>
          </div>
        )}
      </section>

      {/* Invite strip */}
      <Link href="/me#rewards" className="mt-3 flex items-center gap-2 rounded-2xl border border-fox-500/20 bg-fox-500/[0.07] px-4 py-3 text-sm font-semibold text-fox-300 transition hover:bg-fox-500/[0.12] active:scale-[0.99]">
        <Gift className="h-4 w-4 shrink-0" />
        <span className="flex-1">Invite friends. Earn free reward points.</span>
        <ChevronRight className="h-4 w-4" />
      </Link>

      {/* Reward card */}
      <section id="rewards" className="mt-4 overflow-hidden rounded-3xl border border-amber-300/20 bg-gradient-to-br from-amber-500/20 via-amber-400/5 to-transparent p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-400/20 text-amber-300">
            <Crown className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-bold">Daily Reward</p>
            <p className="text-xs text-white/55">{user ? (claimed ? "Claimed today. Come back tomorrow." : "Claim 10 points, once per day.") : "Log in to claim your daily reward."}</p>
          </div>
          {user ? (
            <button onClick={claimReward} disabled={busy || claimed} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-amber-300 px-4 text-xs font-extrabold text-amber-950 transition hover:bg-amber-200 active:scale-95 disabled:opacity-50">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {claimed ? "Claimed" : "Claim"}
            </button>
          ) : (
            <Link href="/login?next=/me" className="inline-flex h-10 shrink-0 items-center rounded-full bg-amber-300 px-4 text-xs font-extrabold text-amber-950">
              Log in
            </Link>
          )}
        </div>
        {user && (
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-black/25 px-4 py-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/60">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" /> My points
            </span>
            <span className="font-display text-xl font-extrabold text-amber-200">{points}</span>
          </div>
        )}
        {rewardMsg && <p className="mt-2 text-xs font-semibold text-amber-200">{rewardMsg}</p>}
      </section>

      {/* Watch history */}
      <section className="mt-5 rounded-3xl border border-white/[0.06] bg-ink-850/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="inline-flex items-center gap-2 font-display text-base font-bold">
            <History className="h-4.5 w-4.5 text-fox-400" /> Watch History
          </h2>
          <Link href="/me/history" prefetch className="inline-flex items-center text-xs font-semibold text-white/45 hover:text-fox-300">
            See all <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {history.length ? (
          <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {history.slice(0, 6).map((h) => {
              const pct = h.duration > 0 ? Math.min(100, (h.progress / h.duration) * 100) : 0;
              return (
                <Link key={h.slug} href={`/watch/${h.slug}`} prefetch className="group w-[104px] shrink-0">
                  <div className="relative aspect-video overflow-hidden rounded-xl bg-ink-700">
                    {h.poster_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={h.poster_url} alt={h.title} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                    ) : null}
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                      <span className="block h-full bg-fox-400" style={{ width: `${pct}%` }} />
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-[11px] font-semibold text-white/70">{h.title}</p>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-white/35">{user ? "Films you watch will appear here." : "Log in to see your watch history."}</p>
        )}
      </section>

      {/* Menu */}
      <section className="mt-4 overflow-hidden rounded-3xl border border-white/[0.06] bg-ink-850/70">
        <MenuRow href={user ? "/me/list" : "/login?next=/me/list"} icon={<ListPlus className="h-4.5 w-4.5" />} label="My List" badge={user ? String(listCount) : undefined} />
        <MenuRow href={user ? "/me/activity" : "/login?next=/me/activity"} icon={<MessageCircle className="h-4.5 w-4.5" />} label="My Activity" badge={user ? String(commentCount) : undefined} />
        <MenuRow href="/me/leaderboard" icon={<Trophy className="h-4.5 w-4.5" />} label="Most Watched Leaderboard" badge={user ? "Top" : "Sign in"} />
        <MenuRow href="/calendar" icon={<CalendarDays className="h-4.5 w-4.5" />} label="Release Calendar" />
        <MenuRow href={user ? "/me/settings" : "/login?next=/me"} icon={<Settings className="h-4.5 w-4.5" />} label="Settings" />
        {user?.isAdmin && (
          <MenuRow href="/admin" prefetch={false} icon={<Shield className="h-4.5 w-4.5" />} label="Admin Panel" hint={`admin.${(process.env.NEXT_PUBLIC_SITE_URL || "https://moviefox.cyou").replace(/^https?:\/\//, "")}`} highlight />
        )}
      </section>

      <p className="mt-6 text-center text-[11px] text-white/25">MovieFox · Watch only licensed or public-domain content.</p>
    </div>
  );
}

function MenuRow({
  href,
  icon,
  label,
  badge,
  hint,
  highlight,
  prefetch = true,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  hint?: string;
  highlight?: boolean;
  prefetch?: boolean;
}) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      className={`flex items-center gap-3 border-b border-white/[0.05] px-4 py-3.5 transition-colors duration-100 last:border-b-0 hover:bg-white/[0.04] active:bg-white/[0.08] ${highlight ? "bg-fox-500/[0.06]" : ""}`}
    >
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${highlight ? "bg-fox-500/15 text-fox-300" : "bg-white/[0.06] text-white/65"}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-semibold ${highlight ? "text-fox-300" : "text-white/85"}`}>{label}</span>
        {hint && <span className="block text-[11px] text-white/35">{hint}</span>}
      </span>
      {badge && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white/60">{badge}</span>}
      <ChevronRight className="h-4 w-4 text-white/30" />
    </Link>
  );
}
