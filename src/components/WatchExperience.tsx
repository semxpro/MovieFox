"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Info, ListPlus, ListCheck, Share2, Check, Star } from "lucide-react";
import VideoPlayer from "@/components/VideoPlayer";
import MovieCard from "@/components/MovieCard";
import Comments from "@/components/Comments";
import { createClientSupabase } from "@/lib/supabase/client";
import { formatRuntime } from "@/lib/format";
import type { Movie, MovieSource, SubtitleTrack } from "@/lib/types";

type WatchFeatures = {
  showDownloads: boolean;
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
  const resumeRef = useRef(initialProgress);

  const activeSource = sources.find((s) => s.id === sourceId) ?? sources[0];

  const handleProgress = useCallback(
    (current: number, duration: number) => {
      if (!userId) return;
      const supabase = createClientSupabase();
      supabase
        .from("watch_history")
        .upsert(
          {
            user_id: userId,
            movie_id: movie.id,
            progress_seconds: Math.floor(current),
            duration_seconds: Math.floor(duration || 0),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,movie_id" }
        )
        .then(() => undefined);
    },
    [movie.id, userId]
  );

  async function toggleList() {
    if (!userId) {
      router.push(`/login?next=/movie/${movie.slug}`);
      return;
    }
    if (listBusy) return;
    setListBusy(true);
    const supabase = createClientSupabase();
    if (inList) {
      await supabase.from("watchlist").delete().eq("user_id", userId).eq("movie_id", movie.id);
      setInList(false);
    } else {
      await supabase.from("watchlist").insert({ user_id: userId, movie_id: movie.id });
      setInList(true);
    }
    setListBusy(false);
  }

  async function share() {
    const url = `${window.location.origin}/movie/${movie.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${movie.title} · MovieFox`, url });
        return;
      }
    } catch {
      // user cancelled, fall through to copy
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  const dubLanguages = Array.from(new Set(sources.map((s) => s.language || "Original")));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-4 sm:px-6">
      <VideoPlayer
        title={`${movie.title}${activeSource ? ` · ${activeSource.label}` : ""}`}
        poster={movie.backdrop_url || movie.poster_url}
        sources={sources}
        sourceId={sourceId}
        onSelectSource={setSourceId}
        subtitles={subtitles}
        onProgress={handleProgress}
        autoPlay
        startAt={resumeRef.current}
        features={{
          scrubPreview: features.playerScrubPreview,
          screenLock: features.playerScreenLock,
          autoNext: features.playerAutoNext,
        }}
      />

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
          {(movie.genres ?? []).slice(0, 2).map((g) => (
            <Link key={g} href={`/search?genre=${encodeURIComponent(g)}`} className="hover:text-fox-300">
              {g}
            </Link>
          ))}
          {movie.runtime_minutes ? <span>{formatRuntime(movie.runtime_minutes)}</span> : null}
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide">{movie.type === "short" ? "Short" : "HD"}</span>
          {dubLanguages.length > 1 ? (
            <span className="rounded-md bg-fox-500/15 px-2 py-0.5 text-[10px] text-fox-300">{dubLanguages.length} audio tracks</span>
          ) : null}
        </div>

        {infoOpen && (
          <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm leading-relaxed text-white/70">
            {movie.description || "No description available."}
          </div>
        )}

        {/* Actions */}
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <button
            onClick={toggleList}
            disabled={listBusy}
            className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition ${
              inList ? "border-fox-500/50 bg-fox-500/15 text-fox-300" : "border-white/10 bg-white/[0.06] text-white/85 hover:bg-white/[0.12]"
            }`}
          >
            {inList ? <ListCheck className="h-4 w-4" /> : <ListPlus className="h-4 w-4" />}
            {inList ? "In my list" : "Add to list"}
          </button>
          <button
            onClick={share}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] font-semibold text-white/85 transition hover:bg-white/[0.12]"
          >
            {copied ? <Check className="h-4 w-4 text-fox-400" /> : <Share2 className="h-4 w-4" />}
            {copied ? "Link copied" : "Share"}
          </button>
          {features.showDownloads && movie.download_enabled && activeSource && (
            <a
              href={activeSource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] font-semibold text-white/85 transition hover:bg-white/[0.12]"
            >
              <Download className="h-4 w-4" /> Download
            </a>
          )}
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
                  s.id === activeSource?.id
                    ? "border-fox-500/60 bg-fox-500/15 text-fox-300"
                    : "border-white/10 bg-white/[0.05] text-white/70 hover:bg-white/[0.1]"
                }`}
              >
                {s.language || "Original"}
                <span className="font-medium text-white/40">· {[s.label, s.quality].filter(Boolean).join(" / ")}</span>
              </button>
            ))}
          </div>
          <div className="fox-gradient mt-4 flex h-11 w-full items-center justify-center rounded-xl px-4 text-center text-sm font-extrabold text-ink-950">
            {movie.title} {activeSource ? `[${activeSource.label}]` : ""}
          </div>
        </section>
      )}

      {/* Suggestions */}
      {suggestions.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold tracking-tight">For you</h2>
            <span className="text-xs text-white/40">More like this</span>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {suggestions.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </div>
        </section>
      )}

      {features.showComments && <Comments movieId={movie.id} userId={userId} />}
    </div>
  );
}
