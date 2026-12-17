"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, Loader2, UserPlus, X } from "lucide-react";
import AuthShell from "@/components/AuthShell";
import { createClientSupabase } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [usernameState, setUsernameState] = useState<"idle" | "checking" | "ok" | "taken" | "invalid">("idle");

  function onUsernameChange(value: string) {
    const clean = value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24);
    setUsername(clean);
    if (!clean) {
      setUsernameState("idle");
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(clean)) {
      setUsernameState("invalid");
      return;
    }
    setUsernameState("checking");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/auth/check-username?username=${encodeURIComponent(clean)}`);
        const json = await res.json();
        setUsernameState(json.available ? "ok" : "taken");
      } catch {
        setUsernameState("idle");
      }
    }, 350);
    return () => clearTimeout(timer);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (displayName.trim().length < 2) return setError("Please enter your display name.");
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return setError("Username must be 3–24 characters: letters, numbers or underscore.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Please enter a valid email address.");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");

    setBusy(true);
    try {
      const res = await fetch(`/api/auth/check-username?username=${encodeURIComponent(username)}`);
      const check = await res.json();
      if (!check.available) {
        setUsernameState("taken");
        setError("That username is already taken. Please choose another one.");
        setBusy(false);
        return;
      }
    } catch {
      // continue; the database still protects usernames
    }

    const supabase = createClientSupabase();
    const origin = window.location.origin;
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { username, display_name: displayName.trim() },
        emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/login?confirmed=1")}`,
      },
    });

    if (err) {
      const msg = err.message || "";
      if (/username/i.test(msg) || /database error/i.test(msg)) {
        setUsernameState("taken");
        setError("That username is already taken. Please choose another one.");
      } else {
        setError(msg || "Could not create your account. Please try again.");
      }
      setBusy(false);
      return;
    }

    if (data.session) {
      router.replace("/");
      router.refresh();
      return;
    }

    setBusy(false);
    setDone(true);
  }

  if (done) {
    return (
      <AuthShell title="Check your email" subtitle="We sent a confirmation link to your inbox.">
        <div className="space-y-4 text-sm leading-relaxed text-white/70">
          <p>
            Open the link in the email to verify <span className="font-semibold text-white">{email}</span>. Then log in
            and start watching.
          </p>
          <p className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs text-white/50">
            Did not get it? Check your spam folder, or try creating the account again with the same email.
          </p>
          <Link
            href="/login"
            className="fox-gradient flex h-12 w-full items-center justify-center rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110"
          >
            Go to login
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create a new account" subtitle="Join MovieFox to build your list and watch anywhere.">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="displayName" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
            Display name
          </label>
          <input
            id="displayName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
            maxLength={40}
            placeholder="Your name"
            className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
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
              required
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="moviefan_01"
              className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 pr-11 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              {usernameState === "checking" && <Loader2 className="h-4 w-4 animate-spin text-white/40" />}
              {usernameState === "ok" && <Check className="h-4 w-4 text-fox-400" />}
              {(usernameState === "taken" || usernameState === "invalid") && <X className="h-4 w-4 text-rose-400" />}
            </span>
          </div>
          {usernameState === "taken" && <p className="mt-1.5 text-xs font-semibold text-rose-400">This username is already taken.</p>}
          {usernameState === "invalid" && <p className="mt-1.5 text-xs font-semibold text-amber-300">Use 3–24 letters, numbers or underscores.</p>}
          {usernameState === "ok" && <p className="mt-1.5 text-xs font-semibold text-fox-400">Username is available.</p>}
        </div>

        <div>
          <label htmlFor="email" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="you@example.com"
            className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete="new-password"
              placeholder="At least 6 characters"
              className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 pr-12 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white/80"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="confirm" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
            Confirm password
          </label>
          <input
            id="confirm"
            type={showPw ? "text" : "password"}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            autoComplete="new-password"
            placeholder="Repeat your password"
            className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
          />
        </div>

        {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="fox-gradient flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-white/50">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-fox-400 hover:text-fox-300">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
