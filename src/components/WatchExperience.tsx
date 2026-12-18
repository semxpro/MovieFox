"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info, ListPlus, ListCheck, Share2, Check, Star, MessageCircle, Sparkles, Users, WifiOff } from "lucide-react";
import VideoPlayer from "@/components/VideoPlayer";
import MovieCard from "@/components/MovieCard";
import Comments from "@/components/Comments";
import { createClientSupabase } from "@/lib/supabase/client";
import { formatRuntime } from "@/lib/format";
import type { CastRef, Movie, MovieSource, SubtitleTrack } from "@/lib/types";

export const GUEST_LIMIT_SECONDS = 30 * 60;
const GUEST_KEY = "mf_guest_watch";

type WatchFeatures = {
  showComments: boolean;
  playerScrubPreview: boolean;
  playerScreenLock: boolean;
  playerAutoNext: boolean;
};

type Props = {
  movie: Movie;
  sources: MovieSource[];
  subtitles: SubtitleTrack[];
  suggestions: Movie[];
  cast?: CastRef[];
  userId: string | null;
  initialInList: boolean;
  initialProgress: number;
  features: WatchFeatures;
};

export default function WatchExperience({
  movie,
  sources,
  subtitles,
  suggestions,
  cast = [],
  userId,
  initialInList,
  initialProgress,
  features,
}: Props) {
  const router = useRouter();
  const defaultSource = sources.find((s) => s.is_default)?.id ?? sources[0]?.id ?? "";
  const [sourceId, setSourceId] = useState(defaultSource);
  const [inList, setInList] = useState(initialInList);
  const [listBusy, setListBusy] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<"foryou" | "comments">("foryou");
  const [partyBusy, setPartyBusy] = useState(false);

  // Guest 30-minute gate (persisted locally between page loads).
  const [blocked, setBlocked] = useState(false);
  const [guestSeconds, setGuestSeconds] = useState(0);
  const lastTimeRef = useRef<number | null>(null);
  const guestRef = useRef(0);
  const resumeRef = useRef(initialProgress);
  const timeRef = useRef(0);
  const lastSaveRef = useRef(0);

  useEffect(() => {
    if (userId) return;
    let stored = 0;
    try {
      stored = Number(localStorage.getItem(GUEST_KEY) || 0) || 0;
    } catch {
      stored = 0;
    }
    guestRef.current = stored;
    setGuestSeconds(stored);
    if (stored >= GUEST_LIMIT_SECONDS) setBlocked(true);
  }, [userId]);

  // Data-saver / slow network notice.
  const [slowNet, setSlowNet] = useState(false);
  useEffect(() => {
    type Conn = { saveData?: boolean; effectiveType?: string; addEventListener?: (t: string, fn: () => void) => void };
    const nav = navigator as Navigator & { connection?: Conn };
    const c = nav.connection;
    if (!c) return;
    const check = () => setSlowNet(Boolean(c.saveData) || String(c.effectiveType || "").includes("2g"));
    check();
    c.addEventListener?.("change", check);
  }, []);

  const activeSource = sources.find((s) => s.id === sourceId) ?? sources[0];

  const handleProgress = useCallback(
    (current: number, duration: number, ended?: boolean) => {
      if (!userId) return;
      const now = Date.now();
      if (!ended && now - lastSaveRef.current < 5000) return;
      lastSaveRef.current = now;
      fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movieId: movie.id, progress: Math.floor(current), duration: Math.floor(duration || 0), completed: Boolean(ended) }),
        keepalive: true,
      }).catch(() => undefined);
    },
    [movie.id, userId]
  );

  // Guest watch-time counter: only counts forward playback time (0.1s–2s steps).
  const handleTime = useCallback(
    (current: number) => {
      timeRef.current = current;
      if (userId || blocked) return;
      const last = lastTimeRef.current;
      lastTimeRef.current = current;
      if (last == null) return;
      const delta = current - last;
      if (delta <= 0 || delta > 2) return;
      guestRef.current += delta;
      if (guestRef.current >= GUEST_LIMIT_SECONDS) {
        guestRef.current = GUEST_LIMIT_SECONDS;
        try {
          localStorage.setItem(GUEST_KEY, String(GUEST_LIMIT_SECONDS));
        } catch {
          // ignore
        }
        setGuestSeconds(GUEST_LIMIT_SECONDS);
        setBlocked(true);
        return;
      }
      if (Math.floor(guestRef.current) % 5 === 0) {
        try {
          localStorage.setItem(GUEST_KEY, String(Math.floor(guestRef.current)));
        } catch {
          // ignore
        }
        setGuestSeconds(Math.floor(guestRef.current));
      }
    },
    [blocked, userId]
  );

  async function toggleList() {
    if (!userId) {
      router.push(`/login?next=/watch/${movie.slug}`);
      return;
    }
    if (listBusy) return;
    setListBusy(true);
    const next = !inList;
    setInList(next); // optimistic
    const supabase = createClientSupabase();
    if (next) {
      const { error } = await supabase.from("watchlist").insert({ user_id: userId, movie_id: movie.id });
      if (error) setInList(false);
    } else {
      const { error } = await supabase.from("watchlist").delete().eq("user_id", userId).eq("movie_id", movie.id);
      if (error) setInList(true);
    }
    setListBusy(false);
  }

  function clipUrl() {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://moviefox.cyou";
    const t = Math.floor(timeRef.current);
    // Domain-hidden sharing: never include storage or gateway URLs.
    return `${origin}/watch/${movie.slug}${t > 5 ? `?t=${t}` : ""}`;
  }

  async function share() {
    const url = clipUrl();
    try {
      if (navigator.share) {
        await navigator.share({ title: `${movie.title} · MovieFox`, text: `${movie.title} on MovieFox`, url });
        return;
      }
    } catch {
      // user cancelled
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function startParty() {
    if (partyBusy) return;
    setPartyBusy(true);
    try {
      const res = await fetch("/api/party", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", movieId: movie.id, slug: movie.slug, position: Math.floor(timeRef.current), playing: false }),
      });
      const json = await res.json();
      if (res.ok && json.url) router.push(json.url);
    } catch {
      // ignore
    }
    setPartyBusy(false);
  }

  const dubLanguages = Array.from(new Set(sources.map((s) => s.language || "Original")));
  const remaining = Math.max(0, GUEST_LIMIT_SECONDS - guestSeconds);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-4 sm:px-6">
      <VideoPlayer
        title={`${movie.title}${activeSource ? ` · ${activeSource.label}` : ""}`}
        poster={movie.backdrop_url || movie.poster_url}
        ambient={movie.backdrop_url || movie.poster_url}
        sources={sources}
        sourceId={sourceId}
        onSelectSource={setSourceId}
        subtitles={subtitles}
        onProgress={handleProgress}
        onTime={handleTime}
        autoPlay
        startAt={resumeRef.current}
        blocked={blocked}
        blockedMessage="Sign in for watching movie"
        features={{
          scrubPreview: features.playerScrubPreview,
          screenLock: features.playerScreenLock,
          autoNext: features.playerAutoNext,
        }}
      />

      {slowNet && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0" /> Slow network detected. Pick a lower quality track to stop buffering.
        </div>
      )}

      {/* Info */}
      <section className="mt-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="font-display text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{movie.title}</h1>
          <button
            onClick={() => setInfoOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/75 transition hover:border-fox-500/40 hover:text-fox-300"
          >
            <Info className="h-3.5 w-3.5" /> Info
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-white/55">
          {movie.rating ? (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Star className="h-3.5 w-3.5 fill-amber-300" /> {Number(movie.rating).toFixed(1)}
            </span>
          ) : null}
          {movie.year ? <span>{movie.year}</span> : null}
          {movie.country ? <span>{movie.country}</span> : null}
          {(movie.genres ?? []).slice(0, 3).map((g) => (
            <Link key={g} href={`/search?genre=${encodeURIComponent(g)}`} className="hover:text-fox-300">
              {g}
            </Link>
          ))}
          {movie.runtime_minutes ? <span>{formatRuntime(movie.runtime_minutes)}</span> : null}
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide">{movie.type === "short" ? "Short" : "HD"}</span>
          {dubLanguages.length > 1 ? (
            <span className="rounded-md bg-fox-500/15 px-2 py-0.5 text-[10px] text-fox-300">{dubLanguages.length} audio tracks</span>
          ) : null}
          {!userId && !blocked && (
            <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] text-white/70">Guest: {Math.max(0, Math.ceil(remaining / 60))} min left</span>
          )}
        </div>

        {movie.director ? (
          <p className="mt-2 text-xs text-white/50">
            Directed by <span className="font-semibold text-white/80">{movie.director}</span>
          </p>
        ) : null}

        {infoOpen && (
          <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm leading-relaxed text-white/70">
            {movie.description || "No description available."}
          </div>
        )}

        {/* Actions: no download button anywhere */}
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <button
            onClick={toggleList}
            disabled={listBusy}
            className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition active:scale-95 ${
              inList ? "border-fox-500/50 bg-fox-500/15 text-fox-300" : "border-white/10 bg-white/[0.06] text-white/85 hover:bg-white/[0.12]"
            }`}
          >
            {inList ? <ListCheck className="h-4 w-4" /> : <ListPlus className="h-4 w-4" />}
            {inList ? "In my list" : "Add to list"}
          </button>
          <button onClick={share} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] font-semibold text-white/85 transition hover:bg-white/[0.12] active:scale-95">
            {copied ? <Check className="h-4 w-4 text-fox-400" /> : <Share2 className="h-4 w-4" />}
            {copied ? "Link copied" : "Share clip"}
          </button>
          <button onClick={startParty} disabled={partyBusy} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] font-semibold text-white/85 transition hover:bg-white/[0.12] active:scale-95 disabled:opacity-50">
            <Users className="h-4 w-4" /> {partyBusy ? "Opening…" : "Watch party"}
          </button>
        </div>
      </section>

      {/* Tracks */}
      {sources.length > 0 && (
        <section className="mt-6">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-bold">Audio &amp; quality</h2>
            <span className="text-xs text-white/40">
              {sources.length} track{sources.length > 1 ? "s" : ""}
              {subtitles.length ? ` · ${subtitles.length} subtitle${subtitles.length > 1 ? "s" : ""}` : ""}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {sources.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSourceId(s.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                  s.id === activeSource?.id ? "border-fox-500/60 bg-fox-500/15 text-fox-300" : "border-white/10 bg-white/[0.05] text-white/70 hover:bg-white/[0.1]"
                }`}
              >
                {s.language || "Original"}
                <span className="font-medium text-white/40">· {[s.label, s.quality].filter(Boolean).join(" / ")}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Cast */}
      {cast.length > 0 && (
        <section className="mt-7">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="font-display text-base font-bold">Cast &amp; crew</h2>
            <span className="text-xs text-white/40">Tap a name to see more</span>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {cast.map((c) => (
              <Link key={`${c.id}-${c.job ?? "actor"}`} href={`/cast/${c.id}`} className="group w-[92px] shrink-0 text-center">
                <span className="mx-auto block h-[92px] w-[92px] overflow-hidden rounded-2xl border border-white/10 bg-ink-800">
                  {c.profile_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.profile_path} alt={c.name} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                  ) : (
                    <span className="grid h-full w-full place-items-center font-display text-2xl font-bold text-white/40">{c.name.slice(0, 1)}</span>
                  )}
                </span>
                <span className="mt-1.5 line-clamp-2 block text-[11px] font-semibold text-white/80 group-hover:text-fox-300">{c.name}</span>
                {c.character_name ? <span className="line-clamp-1 block text-[10px] text-white/40">{c.character_name}</span> : null}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* For You / Comments tabs */}
      <section className="mt-8">
        <div className="mb-4 flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab("foryou")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${tab === "foryou" ? "bg-fox-500 text-ink-950" : "text-white/65 hover:text-white"}`}
          >
            <Sparkles className="h-3.5 w-3.5" /> For You
          </button>
          {features.showComments && (
            <button
              type="button"
              onClick={() => setTab("comments")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${tab === "comments" ? "bg-fox-500 text-ink-950" : "text-white/65 hover:text-white"}`}
            >
              <MessageCircle className="h-3.5 w-3.5" /> Comments
            </button>
          )}
        </div>

        {tab === "foryou" ? (
          suggestions.length > 0 ? (
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold tracking-tight">Suggested for you</h2>
                <span className="text-xs text-white/40">Personalized picks</span>
              </div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                {suggestions.map((m) => (
                  <MovieCard key={m.id} movie={m} />
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-white/35">More suggestions will appear soon.</p>
          )
        ) : (
          <Comments movieId={movie.id} userId={userId} />
        )}
      </section>

      {/* Guest gate modal */}
      {blocked && !userId && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/80 px-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-ink-900 p-6 text-center shadow-2xl">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-fox-500/15 text-fox-300">
              <Star className="h-7 w-7" />
            </span>
            <h2 className="mt-4 font-display text-xl font-extrabold text-white">Sign in for watching movie</h2>
            <p className="mt-2 text-sm text-white/55">You used your 30-minute guest preview. Log in to keep watching, resume on every device and join the leaderboard.</p>
            <Link
              href={`/login?next=/watch/${movie.slug}`}
              className="fox-gradient mt-5 flex h-12 w-full items-center justify-center rounded-xl text-sm font-extrabold text-ink-950 transition hover:brightness-110"
            >
              Sign in to continue
            </Link>
            <Link href="/signup" className="mt-3 inline-block text-xs font-bold text-fox-400 hover:text-fox-300">
              Create a new account
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
