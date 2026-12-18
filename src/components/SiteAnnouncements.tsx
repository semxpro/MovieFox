"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, X } from "lucide-react";
import type { Announcement } from "@/lib/types";

function Cta({ label, url, className }: { label: string; url: string; className: string }) {
  if (/^\//.test(url)) {
    return (
      <Link href={url} className={className}>
        {label}
      </Link>
    );
  }
  if (/^https?:\/\//i.test(url)) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
        {label}
      </a>
    );
  }
  return null;
}

export default function SiteAnnouncements({ announcements, enabled }: { announcements: Announcement[]; enabled: boolean }) {
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const init: Record<string, boolean> = {};
    announcements.forEach((a) => {
      try {
        if (sessionStorage.getItem(`mf-ann-${a.id}`)) init[a.id] = true;
      } catch {
        // storage blocked
      }
    });
    setDismissed(init);
    setReady(true);
  }, [announcements]);

  if (!enabled || !ready || announcements.length === 0) return null;

  function dismiss(id: string) {
    setDismissed((d) => ({ ...d, [id]: true }));
    try {
      sessionStorage.setItem(`mf-ann-${id}`, "1");
    } catch {
      // ignore
    }
  }

  const banners = announcements.filter((a) => a.kind === "banner" && !dismissed[a.id]);
  const modal = announcements.find((a) => a.kind === "modal" && !dismissed[a.id]);

  return (
    <>
      {banners.length > 0 && (
        <div className="mx-auto w-full max-w-6xl space-y-2 px-4 pt-3 sm:px-6">
          {banners.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-fox-500/30 bg-fox-500/10 px-4 py-2.5 text-sm text-fox-100 backdrop-blur"
            >
              <Bell className="h-4 w-4 shrink-0 text-fox-300" />
              <p className="min-w-0 flex-1">
                <span className="font-bold text-white">{a.title}</span>
                {a.body ? <span className="text-white/65"> — {a.body}</span> : null}
              </p>
              {a.cta_label && a.cta_url ? (
                <Cta label={a.cta_label} url={a.cta_url} className="rounded-full bg-fox-500 px-3.5 py-1.5 text-xs font-extrabold text-ink-950 hover:brightness-110" />
              ) : null}
              <button type="button" onClick={() => dismiss(a.id)} aria-label="Dismiss announcement" className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/70 px-4 backdrop-blur-sm" onClick={() => dismiss(modal.id)}>
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl border border-white/10 bg-ink-850 p-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => dismiss(modal.id)}
              aria-label="Close announcement"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-fox-500/15 text-fox-300">
              <Bell className="h-5 w-5" />
            </span>
            <h2 className="mt-4 font-display text-xl font-extrabold tracking-tight text-white">{modal.title}</h2>
            {modal.body ? <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-white/65">{modal.body}</p> : null}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => dismiss(modal.id)} className="inline-flex h-10 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-bold text-white/70 hover:bg-white/10">
                Close
              </button>
              {modal.cta_label && modal.cta_url ? (
                <Cta label={modal.cta_label} url={modal.cta_url} className="inline-flex h-10 items-center rounded-xl bg-fox-500 px-4 text-xs font-extrabold text-ink-950 hover:brightness-110" />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
