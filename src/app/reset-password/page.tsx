"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import AuthShell from "@/components/AuthShell";
import { createClientSupabase } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClientSupabase();
    supabase.auth.getSession().then((res: { data: { session: unknown } }) => {
      if (res.data.session) setReady(true);
      else setError("This reset link is invalid or has expired. Please request a new one.");
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    const supabase = createClientSupabase();
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(err.message || "Could not update your password.");
      return;
    }
    router.replace("/login?reset=1");
    router.refresh();
  }

  return (
    <AuthShell title="Set a new password" subtitle="Choose a strong password for your MovieFox account.">
      {error && <p className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300">{error}</p>}
      {ready ? (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="pw" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
              New password
            </label>
            <input
              id="pw"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
            />
          </div>
          <div>
            <label htmlFor="pw2" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/45">
              Confirm new password
            </label>
            <input
              id="pw2"
              type="password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat your password"
              className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="fox-gradient flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {busy ? "Updating…" : "Update password"}
          </button>
        </form>
      ) : !error ? (
        <div className="flex items-center gap-2 text-sm text-white/50">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking your link…
        </div>
      ) : null}
    </AuthShell>
  );
}
