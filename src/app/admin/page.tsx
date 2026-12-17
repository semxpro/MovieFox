import type { Metadata } from "next";
import Link from "next/link";
import { Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import Logo from "@/components/Logo";
import AdminConsole from "@/components/AdminConsole";
import { getSessionUser, isAdminEmail } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin Panel" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <Denied
        icon={<Lock className="h-7 w-7" />}
        title="No access to Admin Panel"
        message="This area is private. Log in with the MovieFox owner account to continue."
        primary={{ href: "/login?next=/admin", label: "Log in" }}
        secondary={{ href: "/", label: "Back to MovieFox" }}
      />
    );
  }

  if (!isAdminEmail(user.email)) {
    return (
      <Denied
        icon={<ShieldAlert className="h-7 w-7" />}
        title="No access to Admin Panel"
        message={`The account ${user.email ?? ""} is not allowed to open the admin panel. Only the site owner can use it.`}
        primary={{ href: "/", label: "Back to MovieFox" }}
        secondary={{ href: "/me", label: "My account" }}
      />
    );
  }

  return (
    <>
      <AdminConsole email={user.email ?? ""} />
    </>
  );
}

function Denied({
  icon,
  title,
  message,
  primary,
  secondary,
}: {
  icon: React.ReactNode;
  title: string;
  message: string;
  primary: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[480px] -translate-x-1/2 rounded-full bg-rose-500/15 blur-[110px]" />
      <Link href="/" className="relative mb-6 scale-110">
        <Logo />
      </Link>
      <div className="glass relative w-full max-w-md rounded-3xl p-7 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-rose-500/15 text-rose-300">{icon}</span>
        <div className="mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
          <ShieldCheck className="h-3 w-3" /> Restricted area
        </div>
        <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-white/55">{message}</p>
        <div className="mt-6 flex flex-col gap-2">
          <Link
            href={primary.href}
            className="fox-gradient inline-flex h-12 items-center justify-center rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110"
          >
            {primary.label}
          </Link>
          {secondary && (
            <Link
              href={secondary.href}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-sm font-bold text-white/75 transition hover:bg-white/10"
            >
              {secondary.label}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
