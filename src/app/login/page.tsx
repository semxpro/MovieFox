"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import AuthShell from "@/components/AuthShell";
import { createClientSupabase } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    if (params.get("confirmed")) setNotice("Your email is verified. Log in to continue.");
    if (params.get("reset")) setNotice("Password updated. Log in with your new password.");
    if (params.get("error")) setError("That link is invalid or expired. Please try again.");

    const supabase = createClientSupabase();
    supabase.auth.getSession().then((res: { data: { session: unknown } }) => setHasSession(Boolean(res.data.session)));
  }, [params]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const supabase = createClientSupabase();
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setError(err.message || "Could not log in. Check your email and password.");
      setBusy(false);
      return;
    }
    router.replace(next.startsWith("/") ? next : "/");
    router.refresh();
  }

  return (
    <AuthShell
      title="Log in to your account"
      subtitle="Welcome back. Pick up where you left off on MovieFox."
      footer={
        <>
          By continuing you agree to watch only content you have rights to.
        </>
      }
    >
      {notice && (
        <div className="mb-4 rounded-xl border border-fox-500/30 bg-fox-500/10 px-4 py-3 text-sm font-medium text-fox-300">
          {notice}
        </div>
      )}
      {hasSession && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm">
          <span className="text-white/70">You are already logged in.</span>
          <Link href="/" className="rounded-full bg-fox-500 px-3.5 py-1.5 text-xs font-bold text-ink-950">
            Continue
          </Link>
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wider text-white/45">
              Password
            </label>
            <Link href="/forgot-password" className="text-xs font-semibold text-fox-400 hover:text-fox-300">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPw ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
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

        {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="fox-gradient flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-white/50">
        New to MovieFox?{" "}
        <Link href="/signup" className="font-bold text-fox-400 hover:text-fox-300">
          Create a new account
        </Link>
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
