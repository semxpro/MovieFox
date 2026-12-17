import Link from "next/link";
import { Gift, Crown, Sparkles, ChevronRight } from "lucide-react";

export default function PromoBanners() {
  return (
    <div className="space-y-3">
      <div className="premium-banner relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-black/25 text-amber-200">
          <Crown className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15px] font-bold text-amber-50">Unlock Premium Benefits</p>
          <p className="text-xs text-amber-100/75">No ads · HD quality · Premium contents</p>
        </div>
        <Link
          href="/me"
          className="shrink-0 rounded-full bg-amber-50 px-4 py-2 text-xs font-extrabold text-amber-900 transition hover:bg-white"
        >
          Unlock
        </Link>
      </div>

      <div className="invite-banner relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/10 text-fox-300">
          <Gift className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fox-300/90">Daily Reward</p>
          <p className="font-display text-[15px] font-bold text-white">Claim free points every day</p>
        </div>
        <Link
          href="/me#rewards"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-fox-400 px-4 py-2 text-xs font-extrabold text-ink-950 transition hover:brightness-110"
        >
          <Sparkles className="h-3.5 w-3.5" /> Go
        </Link>
      </div>
    </div>
  );
}

export function GenreLinks({ genres }: { genres: string[] }) {
  if (!genres.length) return null;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold tracking-tight sm:text-xl">Explore by genre</h2>
        <Link href="/browse" className="inline-flex items-center gap-0.5 text-xs font-semibold text-white/50 hover:text-fox-400">
          All <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        {genres.map((g) => (
          <Link
            key={g}
            href={`/search?genre=${encodeURIComponent(g)}`}
            className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-[13px] font-semibold text-white/75 transition hover:border-fox-500/50 hover:bg-fox-500/10 hover:text-fox-300"
          >
            {g}
          </Link>
        ))}
      </div>
    </section>
  );
}
