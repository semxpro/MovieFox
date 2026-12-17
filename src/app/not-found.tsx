import Link from "next/link";
import { Film, Home, Search } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 pb-32 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-fox-500/15 text-fox-400">
        <Film className="h-7 w-7" />
      </span>
      <p className="mt-4 font-display text-6xl font-extrabold tracking-tight fox-text">404</p>
      <h1 className="mt-2 font-display text-2xl font-bold">Scene not found</h1>
      <p className="mt-1 max-w-sm text-sm text-white/50">This page or film is not available on MovieFox right now.</p>
      <div className="mt-6 flex gap-3">
        <Link href="/" className="fox-gradient inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-extrabold text-ink-950">
          <Home className="h-4 w-4" /> Home
        </Link>
        <Link href="/browse" className="inline-flex h-11 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-5 text-sm font-bold text-white/80">
          <Search className="h-4 w-4" /> Browse
        </Link>
      </div>
    </div>
  );
}
