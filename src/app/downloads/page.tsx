import type { Metadata } from "next";
import Link from "next/link";
import { ShieldOff } from "lucide-react";

export const metadata: Metadata = { title: "Downloads disabled" };

/** Downloads were removed platform-wide. Direct file links are never exposed. */
export default function DownloadsPage() {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 pb-36 pt-16 text-center sm:px-6">
      <span className="grid h-16 w-16 place-items-center rounded-3xl bg-fox-500/15 text-fox-300">
        <ShieldOff className="h-8 w-8" />
      </span>
      <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight">Downloads are not available</h1>
      <p className="mt-3 text-sm leading-relaxed text-white/50">
        MovieFox streams every title securely in the player. Offline copies and direct file links are disabled to protect creators.
      </p>
      <Link href="/" className="fox-gradient mt-6 inline-flex h-11 items-center rounded-full px-6 text-sm font-extrabold text-ink-950 transition hover:brightness-110 active:scale-95">
        Back to home
      </Link>
    </div>
  );
}
