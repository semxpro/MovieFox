"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Gauge,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Subtitles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { MovieSource } from "@/lib/types";

type Props = {
  title: string;
  poster?: string | null;
  sources: MovieSource[];
  sourceId: string;
  onSelectSource: (id: string) => void;
  onProgress?: (current: number, duration: number) => void;
  autoPlay?: boolean;
};

function fmt(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return h > 0 ? `${h}:${mm}:${String(s).padStart(2, "0")}` : `${mm}:${String(s).padStart(2, "0")}`;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function VideoPlayer({ title, poster, sources, sourceId, onSelectSource, onProgress, autoPlay = true }: Props) {
  const current = sources.find((s) => s.id === sourceId) ?? sources[0];

  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const lastTapRef = useRef<{ time: number; x: number } | null>(null);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProgressSent = useRef(0);
  const startAtRef = useRef(0);
  const currentTimeRef = useRef(0);
  const volumeRef = useRef(1);
  const brightnessRef = useRef(1);
  const touchedSource = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightness] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [subOn, setSubOn] = useState(false);
  const [mini, setMini] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [hud, setHud] = useState<{ key: number; text: string; sub?: string } | null>(null);

  const showHud = useCallback((text: string, sub?: string) => {
    setHud({ key: Date.now(), text, sub });
    if (hudTimer.current) clearTimeout(hudTimer.current);
    hudTimer.current = setTimeout(() => setHud(null), 800);
  }, []);

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
        setSettingsOpen(false);
      }
    }, 3200);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => undefined);
    } else {
      v.pause();
    }
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = Math.min(Math.max(0, v.currentTime + delta), v.duration || 1e9);
      showHud(delta > 0 ? "forward" : "back", `${delta > 0 ? "+" : ""}${delta}s`);
      revealControls();
    },
    [revealControls, showHud]
  );

  const changeVolume = useCallback(
    (next: number) => {
      const clamped = Math.min(1, Math.max(0, next));
      const v = videoRef.current;
      volumeRef.current = clamped;
      setVolume(clamped);
      if (v) {
        v.volume = clamped;
        v.muted = clamped === 0;
      }
      setMuted(clamped === 0);
      showHud(clamped === 0 ? "mute" : "volume", `${Math.round(clamped * 100)}%`);
    },
    [showHud]
  );

  const changeBrightness = useCallback(
    (next: number) => {
      const clamped = Math.min(1.5, Math.max(0.25, next));
      brightnessRef.current = clamped;
      setBrightness(clamped);
      showHud("brightness", `${Math.round(clamped * 100)}%`);
    },
    [showHud]
  );

  currentTimeRef.current = currentTime;
  brightnessRef.current = brightness;
  volumeRef.current = volume;

  // Load a new source (keep the playback position).
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !current) return;
    if (touchedSource.current) startAtRef.current = currentTimeRef.current;
    touchedSource.current = true;
    setLoading(true);
    setCurrentTime(startAtRef.current);
    setDuration(0);
    v.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId]);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Gesture: wheel on right half = volume, left half = brightness.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (mini) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const dir = e.deltaY < 0 ? 1 : -1;
      if (x >= 0.5) changeVolume(volumeRef.current + dir * 0.05);
      else changeBrightness(brightnessRef.current + dir * 0.05);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [changeBrightness, changeVolume, mini]);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.code === "Space" || e.key === "k") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight") seekBy(5);
      else if (e.key === "ArrowLeft") seekBy(-5);
      else if (e.key === "ArrowUp") {
        e.preventDefault();
        changeVolume(volumeRef.current + 0.05);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        changeVolume(volumeRef.current - 0.05);
      } else if (e.key === "m") changeVolume(volumeRef.current === 0 ? 1 : 0);
      else if (e.key === "f") toggleFullscreen();
      else if (e.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekBy, togglePlay, changeVolume]);

  useEffect(() => {
    return () => {
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      if (hudTimer.current) clearTimeout(hudTimer.current);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  function toggleFullscreen() {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else el.requestFullscreen().catch(() => undefined);
  }

  function togglePip() {
    const v = videoRef.current as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<unknown> }) | null;
    if (!v) return;
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => undefined);
    else v.requestPictureInPicture?.().catch(() => undefined);
  }

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const now = Date.now();
    const last = lastTapRef.current;

    if (last && now - last.time < 320 && Math.abs(x - last.x) < 0.4) {
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      lastTapRef.current = null;
      if (x < 0.4) seekBy(-10);
      else if (x > 0.6) seekBy(10);
      else togglePlay();
      return;
    }

    lastTapRef.current = { time: now, x };
    if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
    singleTapTimer.current = setTimeout(() => {
      setShowControls((v) => {
        const next = !v;
        if (next) revealControls();
        return next;
      });
      setSettingsOpen(false);
    }, 260);
  }

  function onLoadedMetadata() {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration || 0);
    if (startAtRef.current > 0.5) {
      try {
        v.currentTime = startAtRef.current;
      } catch {
        // ignore
      }
    }
    v.playbackRate = speed;
    v.volume = volumeRef.current;
    if (autoPlay) {
      v.play().catch(() => {
        setShowControls(true);
      });
    }
  }

  function onTimeUpdate() {
    const v = videoRef.current;
    if (!v) return;
    setCurrentTime(v.currentTime);
    if (v.buffered.length) {
      try {
        setBuffered(v.buffered.end(v.buffered.length - 1));
      } catch {
        // ignore
      }
    }
    if (onProgress && Math.abs(v.currentTime - lastProgressSent.current) > 5) {
      lastProgressSent.current = v.currentTime;
      onProgress(v.currentTime, v.duration || 0);
    }
  }

  function applySpeed(s: number) {
    setSpeed(s);
    if (videoRef.current) videoRef.current.playbackRate = s;
  }

  function toggleSubtitles() {
    const v = videoRef.current;
    if (!v) return;
    const next = !subOn;
    if (v.textTracks.length) {
      for (let i = 0; i < v.textTracks.length; i++) {
        v.textTracks[i].mode = next ? "showing" : "disabled";
      }
    }
    setSubOn(next);
  }

  const progressPct = duration ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration ? Math.min(100, (buffered / duration) * 100) : 0;
  const hasSubtitles = Boolean(current?.subtitle_url);

  if (!current) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-[26px] border border-white/10 bg-ink-850 text-sm text-white/50">
        No playable source for this title yet.
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className={
        mini
          ? "fixed bottom-28 right-3 z-[60] aspect-video w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_20px_60px_-10px_rgba(0,0,0,0.9)]"
          : "relative aspect-video w-full overflow-hidden rounded-[26px] border border-white/10 bg-black shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)]"
      }
      onMouseMove={revealControls}
    >
      <video
        key={current.id}
        ref={videoRef}
        src={current.url}
        poster={poster ?? undefined}
        playsInline
        preload="metadata"
        crossOrigin={hasSubtitles ? "anonymous" : undefined}
        className="h-full w-full object-contain"
        style={{ filter: `brightness(${brightness})` }}
        onLoadedMetadata={onLoadedMetadata}
        onTimeUpdate={onTimeUpdate}
        onPlay={() => {
          setPlaying(true);
          setLoading(false);
          revealControls();
        }}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onCanPlay={() => setLoading(false)}
        onEnded={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onProgress={onTimeUpdate}
      >
        {hasSubtitles ? (
          <track
            kind="subtitles"
            src={current.subtitle_url as string}
            srcLang="en"
            label={current.subtitle_label || "Subtitles"}
            default={subOn}
          />
        ) : null}
      </video>

      {/* Gesture layer */}
      <div className="absolute inset-0 z-[5]" onClick={handleOverlayClick} />

      {loading && (
        <div className="pointer-events-none absolute inset-0 z-[6] grid place-items-center">
          <span className="h-11 w-11 animate-spin rounded-full border-[3px] border-white/20 border-t-fox-400" />
        </div>
      )}

      {!playing && !loading && (
        <button
          onClick={togglePlay}
          aria-label="Play"
          className="absolute left-1/2 top-1/2 z-10 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-fox-500 text-ink-950 shadow-[0_0_0_10px_rgba(0,224,122,0.18)] transition hover:scale-105"
        >
          <Play className="ml-1 h-7 w-7 fill-ink-950" />
        </button>
      )}

      {/* HUD */}
      {hud && (
        <div key={hud.key} className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 animate-pop">
          <div className="flex flex-col items-center gap-1 rounded-2xl bg-black/70 px-5 py-3 backdrop-blur">
            <span className="text-sm font-bold text-white">
              {hud.text === "forward" ? "»" : hud.text === "back" ? "«" : hud.text === "volume" ? "🔊" : hud.text === "mute" ? "🔇" : "☀"}
            </span>
            <span className="text-sm font-bold text-fox-300">{hud.sub}</span>
          </div>
        </div>
      )}

      {/* Top title bar */}
      {showControls && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 bg-gradient-to-b from-black/75 to-transparent px-4 pb-8 pt-3">
          <p className="line-clamp-1 text-sm font-semibold text-white/90">{title}</p>
          {current.language && current.language !== "Original" ? (
            <span className="rounded-full bg-fox-500/20 px-2 py-0.5 text-[10px] font-bold text-fox-300">{current.language}</span>
          ) : null}
        </div>
      )}

      {/* Controls */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-2.5 pt-8 transition-opacity duration-200 ${
          showControls ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        {/* Settings panel */}
        {settingsOpen && (
          <div className="absolute bottom-[74px] right-3 z-30 w-64 max-w-[calc(100%-24px)] overflow-hidden rounded-2xl border border-white/10 bg-ink-850/95 p-2 shadow-2xl backdrop-blur-2xl">
            <div className="max-h-[min(56vh,340px)] space-y-3 overflow-y-auto pr-0.5">
              <div>
                <p className="flex items-center gap-1.5 px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
                  <Gauge className="h-3 w-3" /> Quality
                </p>
                {sources.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      onSelectSource(s.id);
                      setSettingsOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-white/85 transition hover:bg-white/10"
                  >
                    <span>
                      {s.label}
                      <span className="ml-2 text-[11px] font-medium text-white/40">{s.language}</span>
                    </span>
                    {s.id === current.id && <Check className="h-4 w-4 text-fox-400" />}
                  </button>
                ))}
              </div>

              <div>
                <p className="flex items-center gap-1.5 px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
                  <Subtitles className="h-3 w-3" /> Subtitles
                </p>
                <button
                  disabled={!hasSubtitles}
                  onClick={() => {
                    toggleSubtitles();
                    setSettingsOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-white/85 transition hover:bg-white/10 disabled:opacity-40"
                >
                  {hasSubtitles ? (subOn ? "Subtitles on" : "Turn on") : "No subtitles"}
                  {hasSubtitles && subOn && <Check className="h-4 w-4 text-fox-400" />}
                </button>
              </div>

              <div>
                <p className="flex items-center gap-1.5 px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
                  <Settings className="h-3 w-3" /> Playback speed
                </p>
                <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      onClick={() => applySpeed(s)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                        speed === s ? "bg-fox-500 text-ink-950" : "bg-white/10 text-white/75 hover:bg-white/20"
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Seek bar */}
        <div className="relative mb-2 h-4 w-full">
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/20">
            <div className="absolute inset-y-0 left-0 bg-white/30" style={{ width: `${bufferedPct}%` }} />
            <div className="absolute inset-y-0 left-0 bg-fox-400" style={{ width: `${progressPct}%` }} />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={currentTime}
            aria-label="Seek"
            onChange={(e) => {
              const v = videoRef.current;
              const t = Number(e.target.value);
              if (v) v.currentTime = t;
              setCurrentTime(t);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          <span
            className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fox-400 shadow"
            style={{ left: `${progressPct}%` }}
          />
        </div>

        {/* Buttons row */}
        <div className="flex items-center gap-1 text-white">
          <button onClick={togglePlay} aria-label={playing ? "Pause" : "Play"} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
            {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
          </button>
          <button onClick={() => seekBy(-10)} aria-label="Back 10 seconds" className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
            <RotateCcw className="h-4.5 w-4.5" />
          </button>
          <button onClick={() => seekBy(10)} aria-label="Forward 10 seconds" className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
            <RotateCw className="h-4.5 w-4.5" />
          </button>

          <span className="ml-1 whitespace-nowrap text-[11px] font-semibold tabular-nums text-white/80 sm:text-xs">
            {fmt(currentTime)} / {fmt(duration)}
          </span>

          <div className="ml-auto flex items-center gap-0.5">
            <button
              onClick={() => changeVolume(muted ? 1 : 0)}
              aria-label={muted ? "Unmute" : "Mute"}
              className="hidden h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 sm:grid"
            >
              {muted || volume === 0 ? <VolumeX className="h-4.5 w-4.5" /> : <Volume2 className="h-4.5 w-4.5" />}
            </button>
            <button
              onClick={() => {
                toggleSubtitles();
              }}
              disabled={!hasSubtitles}
              aria-label="Subtitles"
              className={`grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 disabled:opacity-35 ${subOn ? "text-fox-400" : ""}`}
            >
              <Subtitles className="h-4.5 w-4.5" />
            </button>
            <button
              onClick={() => setSettingsOpen((v) => !v)}
              aria-label="Settings"
              className={`grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 ${settingsOpen ? "text-fox-400" : ""}`}
            >
              <Settings className="h-4.5 w-4.5" />
            </button>
            <button onClick={togglePip} aria-label="Picture in picture" className="hidden h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 sm:grid">
              <PictureInPicture2 className="h-4.5 w-4.5" />
            </button>
            <button
              onClick={() => setMini((v) => !v)}
              aria-label={mini ? "Exit mini player" : "Mini player"}
              className={`grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 ${mini ? "text-fox-400" : ""}`}
            >
              <span className="relative block h-4.5 w-4.5 rounded-[5px] border-2 border-current">
                <span className="absolute bottom-0.5 right-0.5 h-1.5 w-1.5 rounded-[2px] bg-current" />
              </span>
            </button>
            <button onClick={toggleFullscreen} aria-label="Fullscreen" className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
              {fullscreen ? <Minimize className="h-4.5 w-4.5" /> : <Maximize className="h-4.5 w-4.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
