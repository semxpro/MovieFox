"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Compass, Home, Play, Trophy, Tv, User } from "lucide-react";
import type { FeatureFlags } from "@/lib/types";

const HIDDEN = ["/login", "/signup", "/forgot-password", "/reset-password", "/admin", "/party"];

type NavFeatures = Pick<FeatureFlags, "showBrowse" | "showShorts" | "showSeries">;

export default function BottomNav({ features }: { features?: NavFeatures }) {
  const pathname = usePathname();
  const [pending, setPending] = useState<string | null>(null);

  // Sync the optimistic highlight with the real route as soon as it changes.
  useEffect(() => {
    setPending(null);
  }, [pathname]);

  if (HIDDEN.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null;

  const activePath = pending ?? pathname;
  const items = [
    { href: "/", label: "Home", icon: Home },
    ...(features?.showBrowse !== false ? [{ href: "/browse", label: "Browse", icon: Compass }] : []),
    ...(features?.showSeries !== false ? [{ href: "/series", label: "Series", icon: Tv }] : []),
    ...(features?.showShorts !== false ? [{ href: "/shorts", label: "Shorts", icon: Play, center: true }] : []),
    { href: "/me/leaderboard", label: "Top", icon: Trophy },
    { href: "/me", label: "Me", icon: User },
  ];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] pt-2">
      <nav className="pointer-events-auto flex w-full max-w-md touch-manipulation items-end justify-between rounded-[26px] border border-white/10 bg-ink-850/90 px-2 py-2 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.9)] backdrop-blur-2xl">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? activePath === "/" : activePath === item.href || activePath.startsWith(item.href + "/");

          if ("center" in item && item.center) {
            return (
              <Link key={item.href} href={item.href} prefetch onPointerDown={() => setPending(item.href)} className="group relative -mt-7 flex flex-1 flex-col items-center gap-1">
                <span className="grid h-12 w-12 place-items-center rounded-full border-[3px] border-ink-850 bg-gradient-to-br from-rose-500 via-orange-500 to-amber-400 shadow-[0_8px_24px_-6px_rgba(251,113,133,0.8)] transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
                  <Play className="h-5 w-5 fill-white text-white" />
                </span>
                <span className="text-[10px] font-semibold text-white/60">{item.label}</span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              onPointerDown={() => setPending(item.href)}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-semibold transition-colors duration-100 active:scale-95 ${active ? "text-fox-400" : "text-white/50 hover:text-white/80"}`}
            >
              <span className={`relative grid h-8 w-10 place-items-center rounded-xl transition-colors duration-100 ${active ? "bg-fox-500/15" : ""}`}>
                <Icon className="h-5 w-5" />
                {active && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-fox-400" />}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
