"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Search, User } from "lucide-react";
import Logo from "@/components/Logo";
import type { FeatureFlags } from "@/lib/types";

const HIDDEN = ["/login", "/signup", "/forgot-password", "/reset-password", "/admin"];

type HeaderFeatures = Pick<FeatureFlags, "showBrowse" | "showShorts" | "showSeries">;

export default function SiteHeader({
  siteName = "MovieFox",
  logoUrl = "",
  features,
}: {
  siteName?: string;
  logoUrl?: string;
  features?: HeaderFeatures;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");

  if (HIDDEN.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null;

  const showBrowse = features?.showBrowse !== false;
  const showShorts = features?.showShorts !== false;
  const showSeries = features?.showSeries !== false;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label={`${siteName} home`} className="shrink-0">
          <Logo siteName={siteName} logoUrl={logoUrl} />
        </Link>

        <form onSubmit={submit} className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2 sm:ml-6 sm:justify-start">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-white/35" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              type="search"
              placeholder="Search movies, genres, years…"
              aria-label="Search movies"
              className="h-10 w-full rounded-full border border-white/10 bg-white/5 pl-9 pr-4 text-sm text-white placeholder:text-white/35 outline-none transition focus:border-fox-500/60 focus:bg-white/10 focus:ring-2 focus:ring-fox-500/20"
            />
          </div>
          <button
            type="submit"
            className="fox-gradient hidden h-10 shrink-0 items-center rounded-full px-5 text-sm font-bold text-ink-950 transition hover:brightness-110 sm:inline-flex"
          >
            Search
          </button>
        </form>

        <nav className="hidden items-center gap-1 md:flex">
          {showBrowse && (
            <Link href="/browse" className="rounded-full px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/5 hover:text-white">
              Browse
            </Link>
          )}
          {showSeries && (
            <Link href="/series" className="rounded-full px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/5 hover:text-white">
              Series
            </Link>
          )}
          {showShorts && (
            <Link href="/shorts" className="rounded-full px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/5 hover:text-white">
              Shorts
            </Link>
          )}
        </nav>

        <Link
          href="/me"
          aria-label="My account"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5 text-white/80 transition hover:border-fox-500/50 hover:text-fox-400"
        >
          <User className="h-5 w-5" />
        </Link>
      </div>
    </header>
  );
}

export function BackButton() {
  const router = useRouter();
  return (
    <button
      onClick={() => router.back()}
      className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/10"
      aria-label="Go back"
    >
      <ArrowLeft className="h-4 w-4" />
    </button>
  );
}

export function SiteFooter({ text }: { text: string }) {
  const pathname = usePathname();
  if (HIDDEN.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null;
  if (!text) return null;
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 text-center text-[11px] leading-relaxed text-white/30 sm:px-6">
      {text}
    </footer>
  );
}
