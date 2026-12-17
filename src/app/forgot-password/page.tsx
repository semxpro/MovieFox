"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, Loader2, MailCheck } from "lucide-react";
import AuthShell from "@/components/AuthShell";
import { createClientSupabase } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const supabase = createClientSupabase();
    const origin = window.location.origin;
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
    });
    setBusy(false);
    if (err) {
      setError(err.message || "Could not send the reset email. Please try again.");
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <AuthShell title="Check your email" subtitle="We sent a password reset link.">
        <div className="space-y-4 text-sm leading-relaxed text-white/70">
          <div className="flex items-center gap-3 rounded-xl border border-fox-500/25 bg-fox-500/10 px-4 py-3 text-fox-300">
            <MailCheck className="h-5 w-5 shrink-0" />
            <span>
              Open the link sent to <span className="font-bold">{email}</span> to set a new password.
            </span>
          </div>
          <Link
            href="/login"
            className="fox-gradient flex h-12 w-full items-center justify-center rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110"
          >
            Back to login
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Forgot password" subtitle="Enter your email and we will send you a reset link.">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="you@example.com"
            className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
          />
        </div>
        {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="fox-gradient flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          {busy ? "Sending…" : "Send reset link"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-white/50">
        Remembered it?{" "}
        <Link href="/login" className="font-bold text-fox-400 hover:text-fox-300">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
