"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Loader2, LogOut, Save, X } from "lucide-react";
import { createClientSupabase } from "@/lib/supabase/client";

export default function SettingsForm({
  userId,
  email,
  initialDisplayName,
  initialUsername,
}: {
  userId: string;
  email: string;
  initialDisplayName: string;
  initialUsername: string;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [username, setUsername] = useState(initialUsername);
  const [usernameState, setUsernameState] = useState<"idle" | "checking" | "ok" | "taken" | "invalid">("idle");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  function onUsernameChange(value: string) {
    const clean = value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24);
    setUsername(clean);
    if (!clean || clean === initialUsername) {
      setUsernameState("idle");
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(clean)) {
      setUsernameState("invalid");
      return;
    }
    setUsernameState("checking");
    setTimeout(async () => {
      try {
        const res = await fetch(`/api/auth/check-username?username=${encodeURIComponent(clean)}`);
        const json = await res.json();
        setUsernameState(json.available ? "ok" : "taken");
      } catch {
        setUsernameState("idle");
      }
    }, 350);
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (displayName.trim().length < 2) return setErr("Display name must be at least 2 characters.");
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return setErr("Username must be 3–24 letters, numbers or underscores.");

    setBusy(true);
    if (username !== initialUsername) {
      try {
        const res = await fetch(`/api/auth/check-username?username=${encodeURIComponent(username)}`);
        const check = await res.json();
        if (!check.available) {
          setUsernameState("taken");
          setErr("That username is already taken.");
          setBusy(false);
          return;
        }
      } catch {
        // fall through
      }
    }

    const supabase = createClientSupabase();
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName.trim(), username })
      .eq("id", userId);
    setBusy(false);
    if (error) {
      setErr(error.code === "23505" ? "That username is already taken." : "Could not save your profile. Please try again.");
      return;
    }
    setMsg("Profile saved.");
    router.refresh();
  }

  async function sendReset() {
    setPwMsg("");
    setPwErr("");
    setBusy(true);
    const supabase = createClientSupabase();
    const origin = window.location.origin;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
    });
    setBusy(false);
    if (error) setPwErr("Could not send the reset email. Please try again.");
    else setPwMsg("We sent a password reset link to your email.");
  }

  async function signOut() {
    const supabase = createClientSupabase();
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <form onSubmit={saveProfile} className="glass space-y-4 rounded-3xl p-5">
        <h2 className="font-display text-lg font-bold">Profile</h2>

        <div>
          <label htmlFor="displayName" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
            Display name
          </label>
          <input
            id="displayName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={40}
            className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
          />
        </div>

        <div>
          <label htmlFor="username" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
            Username
          </label>
          <div className="relative">
            <input
              id="username"
              value={username}
              onChange={(e) => onUsernameChange(e.target.value)}
              autoCapitalize="none"
              spellCheck={false}
              className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 pr-11 text-sm outline-none transition focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              {usernameState === "checking" && <Loader2 className="h-4 w-4 animate-spin text-white/40" />}
              {usernameState === "ok" && <Check className="h-4 w-4 text-fox-400" />}
              {(usernameState === "taken" || usernameState === "invalid") && <X className="h-4 w-4 text-rose-400" />}
            </span>
          </div>
          {usernameState === "taken" && <p className="mt-1.5 text-xs font-semibold text-rose-400">This username is already taken.</p>}
          {usernameState === "ok" && <p className="mt-1.5 text-xs font-semibold text-fox-400">Username is available.</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">Email</label>
          <input
            value={email}
            disabled
            className="h-12 w-full cursor-not-allowed rounded-xl border border-white/10 bg-white/[0.02] px-4 text-sm text-white/45"
          />
        </div>

        {err && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300">{err}</p>}
        {msg && <p className="rounded-xl border border-fox-500/30 bg-fox-500/10 px-4 py-2.5 text-sm font-medium text-fox-300">{msg}</p>}

        <button
          type="submit"
          disabled={busy}
          className="fox-gradient flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save changes
        </button>
      </form>

      <section className="glass space-y-3 rounded-3xl p-5">
        <h2 className="font-display text-lg font-bold">Password</h2>
        <p className="text-sm leading-relaxed text-white/55">
          We will send a secure reset link to <span className="font-semibold text-white/80">{email}</span>.
        </p>
        {pwErr && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300">{pwErr}</p>}
        {pwMsg && <p className="rounded-xl border border-fox-500/30 bg-fox-500/10 px-4 py-2.5 text-sm font-medium text-fox-300">{pwMsg}</p>}
        <button
          onClick={sendReset}
          disabled={busy}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-4 text-sm font-bold text-white/85 transition hover:bg-white/[0.12] disabled:opacity-60"
        >
          <KeyRound className="h-4 w-4" /> Send password reset link
        </button>
      </section>

      <button
        onClick={signOut}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/10 text-sm font-bold text-rose-300 transition hover:bg-rose-500/20"
      >
        <LogOut className="h-4 w-4" /> Log out
      </button>
    </div>
  );
}
