"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronsDown,
  ChevronsUp,
  Lock,
  LockOpen,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { MovieSource, SubtitleTrack } from "@/lib/types";
import { getPlayerPlugins, type PlayerPluginContext } from "@/lib/player-plugins";
import "@/components/player/plugins";

type Props = {
  title: string;
  poster?: string | null;
  sources: MovieSource[];
  sourceId: string;
  onSelectSource: (id: string) => void;
  subtitles?: SubtitleTrack[];
  onProgress?: (current: number, duration: number) => void;
  autoPlay?: boolean;
  startAt?: number;
  features?: {
    scrubPreview?: boolean;
    screenLock?: boolean;
    autoNext?: boolean;
  };
  next?: { label: string; title: string; poster?: string | null; onClick: () => void } | null;
};

function fmt(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return h > 0 ? `${h}:${mm}:${String(s).padStart(2, "0")}` : `${mm}:${String(s).padStart(2, "0")}`;
}

export default function VideoPlayer({
  title,
  poster,
  sources,
  sourceId,
  onSelectSource,
  subtitles = [],
  onProgress,
  autoPlay = true,
  startAt = 0,
  features,
  next = null,
}: Props) {
  const scrubPreview = features?.scrubPreview !== false;
  const screenLockEnabled = features?.screenLock !== false;
  const autoNext = features?.autoNext !== false;

  const current = sources.find((s) => s.id === sourceId) ?? sources[0];
  const tracks = useMemo(() => subtitles.filter((s) => s && s.url), [subtitles]);
  const tracksKey = tracks.map((t) => t.id).join("|");

  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const lastTapRef = useRef<{ time: number; x: number } | null>(null);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProgressSent = useRef(0);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const volumeRef = useRef(1);
  const mutedRef = useRef(false);
  const brightnessRef = useRef(1);
  const speedRef = useRef(1);
  const lockedRef = useRef(false);
  const loadedIdRef = useRef("");
  const pendingResumeRef = useRef<{ time: number; play: boolean } | null>(null);
  const initialResumeDoneRef = useRef(false);
  const subInitRef = useRef("");
  const previewFailedRef = useRef(false);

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
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [zoom, setZoom] = useState(100);
  const [sleepAt, setSleepAt] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [mini, setMini] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [activeSubId, setActiveSubId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ time: number; pct: number } | null>(null);
  const [hud, setHud] = useState<{ key: number; kind: string; value: string } | null>(null);

  currentTimeRef.current = currentTime;
  durationRef.current = duration;
  brightnessRef.current = brightness;
  volumeRef.current = volume;
  mutedRef.current = muted;
  speedRef.current = speed;
  lockedRef.current = locked;

  const plugins = useMemo(() => getPlayerPlugins(), []);
  const settingsPlugins = plugins.filter((p) => p.slot === "settings" && p.Panel);
  const toolbarPlugins = plugins.filter((p) => p.slot === "toolbar" && p.Control);

  const showHud = useCallback((kind: string, value: string) => {
    setHud({ key: Date.now(), kind, value });
    if (hudTimer.current) clearTimeout(hudTimer.current);
    hudTimer.current = setTimeout(() => setHud(null), 850);
  }, []);

  const revealControls = useCallback(() => {
    if (lockedRef.current) return;
    setShowControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      const v = videoRef.current;
      if (v && !v.paused) {
        setShowControls(false);
        setSettingsOpen(false);
      }
    }, 3200);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || lockedRef.current) return;
    if (v.paused) v.play().catch(() => undefined);
    else v.pause();
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v || lockedRef.current) return;
      const dur = Number.isFinite(v.duration) ? v.duration : 1e9;
      const t = Math.min(Math.max(0, v.currentTime + delta), dur);
      v.currentTime = t;
      setCurrentTime(t);
      showHud(delta > 0 ? "forward" : "back", `${delta > 0 ? "+" : "−"}${Math.abs(delta) >= 60 ? `${Math.abs(delta) / 60} min` : `${Math.abs(delta)}s`}`);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        if (v && !v.paused && !lockedRef.current) {
          setShowControls(false);
          setSettingsOpen(false);
        }
      }, 1800);
    },
    [showHud]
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
      mutedRef.current = clamped === 0;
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

  const applySpeed = useCallback((s: number) => {
    speedRef.current = s;
    setSpeed(s);
    if (videoRef.current) videoRef.current.playbackRate = s;
  }, []);

  const setSleepMinutes = useCallback(
    (minutes: number | null) => {
      if (minutes == null) {
        setSleepAt(null);
        showHud("sleep", "Off");
      } else {
        setSleepAt(Date.now() + minutes * 60000);
        showHud("sleep", `${minutes} min`);
      }
    },
    [showHud]
  );

  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else el.requestFullscreen().catch(() => undefined);
  }, []);

  const lockScreen = useCallback(() => {
    lockedRef.current = true;
    setLocked(true);
    setShowControls(false);
    setSettingsOpen(false);
    setPreview(null);
  }, []);

  const unlockScreen = useCallback(() => {
    lockedRef.current = false;
    setLocked(false);
    revealControls();
  }, [revealControls]);

  // Switching the source (quality / dub) keeps the position and playing state.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !current) return;
    if (loadedIdRef.current === current.id) return;
    const hadSource = loadedIdRef.current !== "";
    if (hadSource) {
      pendingResumeRef.current = { time: v.currentTime || currentTimeRef.current, play: !v.paused && !v.ended };
    }
    loadedIdRef.current = current.id;
    setLoading(true);
    setPreview(null);
    setHud(null);
    setCurrentTime(hadSource ? pendingResumeRef.current!.time : Math.max(0, startAt));
    setDuration(0);
    setBuffered(0);
    v.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Default subtitle track when the subtitle set changes (movie or episode).
  useEffect(() => {
    if (subInitRef.current === tracksKey) return;
    subInitRef.current = tracksKey;
    const def = tracks.find((t) => t.is_default) ?? null;
    setActiveSubId(def ? def.id : null);
  }, [tracksKey, tracks]);

  // Apply the active subtitle without reloading the video.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const list = tracks;
    const idx = list.findIndex((t) => t.id === activeSubId);
    const apply = () => {
      for (let i = 0; i < v.textTracks.length; i++) {
        v.textTracks[i].mode = i === idx ? "showing" : "disabled";
      }
    };
    apply();
    const t1 = setTimeout(apply, 250);
    const t2 = setTimeout(apply, 1200);
    v.addEventListener("loadedmetadata", apply);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      v.removeEventListener("loadedmetadata", apply);
    };
  }, [activeSubId, tracksKey, tracks, current?.id]);

  // Sleep timer.
  useEffect(() => {
    if (!sleepAt) return;
    const t = setInterval(() => {
      if (Date.now() >= sleepAt) {
        videoRef.current?.pause();
        setSleepAt(null);
        if (!lockedRef.current) setShowControls(true);
        showHud("sleep", "Paused");
      }
    }, 1000);
    return () => clearInterval(t);
  }, [sleepAt, showHud]);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === "Escape") {
        if (lockedRef.current) unlockScreen();
        else setSettingsOpen(false);
        return;
      }
      if (lockedRef.current) return;
      if (e.code === "Space" || e.key === "k") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight") seekBy(5);
      else if (e.key === "ArrowLeft") seekBy(-5);
      else if (e.key === "PageUp") {
        e.preventDefault();
        seekBy(60);
      } else if (e.key === "PageDown") {
        e.preventDefault();
        seekBy(-60);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        changeVolume(volumeRef.current + 0.05);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        changeVolume(volumeRef.current - 0.05);
      } else if (e.key === "m") changeVolume(volumeRef.current === 0 ? 1 : 0);
      else if (e.key === "f") toggleFullscreen();
      else if (e.key === "l" && screenLockEnabled) lockScreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [changeVolume, lockScreen, screenLockEnabled, seekBy, toggleFullscreen, togglePlay, unlockScreen]);

  // Wheel: right half = volume, left half = brightness.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (mini || lockedRef.current) return;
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

  useEffect(() => {
    return () => {
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      if (hudTimer.current) clearTimeout(hudTimer.current);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  function togglePip() {
    const v = videoRef.current as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<unknown> }) | null;
    if (!v) return;
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => undefined);
    else v.requestPictureInPicture?.().catch(() => undefined);
  }

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (lockedRef.current) return;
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
      if (lockedRef.current) return;
      setShowControls((v) => {
        const nextValue = !v;
        if (nextValue) revealControls();
        else setSettingsOpen(false);
        return nextValue;
      });
    }, 240);
  }

  function onLoadedMetadata() {
    const v = videoRef.current;
    if (!v) return;
    setDuration(Number.isFinite(v.duration) ? v.duration : 0);
    if (previewVideoRef.current) {
      try {
        previewVideoRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    v.playbackRate = speedRef.current;
    v.volume = volumeRef.current;
    v.muted = mutedRef.current;

    const pending = pendingResumeRef.current;
    if (pending) {
      pendingResumeRef.current = null;
      try {
        v.currentTime = Math.min(pending.time, Math.max(0, (v.duration || pending.time) - 0.2));
      } catch {
        // ignore
      }
      if (pending.play) v.play().catch(() => setShowControls(true));
      return;
    }
    if (!initialResumeDoneRef.current) {
      initialResumeDoneRef.current = true;
      if (startAt > 15) {
        try {
          v.currentTime = startAt;
        } catch {
          // ignore
        }
      }
    }
    if (autoPlay) v.play().catch(() => setShowControls(true));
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

  function drawPreview() {
    const pv = previewVideoRef.current;
    const canvas = canvasRef.current;
    if (!pv || !canvas || previewFailedRef.current) return;
    if (pv.readyState < 2 || pv.videoWidth === 0) return;
    try {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(pv, 0, 0, canvas.width, canvas.height);
    } catch {
      previewFailedRef.current = true;
    }
  }

  function requestPreviewFrame(t: number) {
    const pv = previewVideoRef.current;
    if (!pv || pv.readyState < 1) return;
    const dur = Number.isFinite(pv.duration) && pv.duration > 0 ? pv.duration : durationRef.current;
    const target = Math.max(0, Math.min(t, Math.max(0, dur - 0.1)));
    if (Math.abs(pv.currentTime - target) > 0.12) {
      try {
        pv.currentTime = target;
      } catch {
        // ignore
      }
    } else if (!pv.seeking) {
      drawPreview();
    }
  }

  function onBarPointer(e: React.PointerEvent<HTMLDivElement>) {
    if (!scrubPreview || lockedRef.current || !durationRef.current || !barRef.current) return;
    const rect = barRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const t = ratio * durationRef.current;
    setPreview({ time: t, pct: ratio * 100 });
    requestPreviewFrame(t);
  }

  useEffect(() => {
    if (preview) drawPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview?.time]);

  const progressPct = duration ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration ? Math.min(100, (buffered / duration) * 100) : 0;
  const hasSubtitles = tracks.length > 0;
  const crossOrigin = hasSubtitles && /^https?:\/\//i.test(current?.url || "") ? "anonymous" : undefined;

  const ctx: PlayerPluginContext = {
    playing,
    currentTime,
    duration,
    speed,
    setSpeed: applySpeed,
    fit,
    setFit,
    zoom,
    setZoom,
    sleepAt,
    setSleepMinutes,
    sources: sources.map((s) => ({ id: s.id, label: s.label, url: s.url, language: s.language || "Original", quality: s.quality })),
    sourceId: current?.id ?? "",
    selectSource: (id) => {
      if (id !== current?.id) onSelectSource(id);
    },
    subtitles: tracks.map((t) => ({ id: t.id, label: t.label, language: t.language, url: t.url })),
    activeSubtitleId: activeSubId,
    selectSubtitle: (id) => setActiveSubId(id),
    next: autoNext && next ? { label: `Next: ${next.title}`, onClick: next.onClick } : null,
    closeSettings: () => setSettingsOpen(false),
    pause: () => {
      videoRef.current?.pause();
      if (!lockedRef.current) setShowControls(true);
    },
  };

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
        ref={videoRef}
        src={current.url}
        poster={poster ?? undefined}
        playsInline
        preload="metadata"
        crossOrigin={crossOrigin}
        className="h-full w-full transition-transform duration-200"
        style={{
          filter: `brightness(${brightness})`,
          objectFit: fit,
          transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
        }}
        onLoadedMetadata={onLoadedMetadata}
        onTimeUpdate={onTimeUpdate}
        onPlay={() => {
          setPlaying(true);
          setLoading(false);
          revealControls();
        }}
        onPause={() => {
          setPlaying(false);
          if (!lockedRef.current) setShowControls(true);
        }}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onCanPlay={() => setLoading(false)}
        onEnded={() => {
          setPlaying(false);
          setPreview(null);
          if (autoNext && next) {
            next.onClick();
            return;
          }
          setShowControls(true);
        }}
        onProgress={onTimeUpdate}
        onError={() => {
          setLoading(false);
          setPlaying(false);
        }}
      >
        {tracks.map((t) => (
          <track key={t.id} kind="subtitles" src={t.url} srcLang={t.language || "en"} label={t.label || "Subtitle"} />
        ))}
      </video>

      {/* Hidden helper video for scrub preview frames */}
      {scrubPreview && (
        <video
          ref={previewVideoRef}
          src={current.url}
          muted
          playsInline
          preload="metadata"
          crossOrigin={crossOrigin}
          className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0"
          onSeeked={drawPreview}
          onLoadedData={drawPreview}
        />
      )}

      {/* Gesture layer */}
      {!locked && <div className="absolute inset-0 z-[5]" onClick={handleOverlayClick} />}

      {loading && !locked && (
        <div className="pointer-events-none absolute inset-0 z-[6] grid place-items-center">
          <span className="h-11 w-11 animate-spin rounded-full border-[3px] border-white/20 border-t-fox-400" />
        </div>
      )}

      {!playing && !loading && !locked && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play"
          className="absolute left-1/2 top-1/2 z-10 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-fox-500 text-ink-950 shadow-[0_0_0_10px_rgba(0,224,122,0.18)] transition hover:scale-105"
        >
          <Play className="ml-1 h-7 w-7 fill-ink-950" />
        </button>
      )}

      {/* HUD */}
      {hud && !locked && (
        <div key={hud.key} className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 animate-pop">
          <div className="flex flex-col items-center gap-1 rounded-2xl bg-black/70 px-5 py-3 backdrop-blur">
            <span className="text-sm font-bold text-white">
              {hud.kind === "forward" ? "»" : hud.kind === "back" ? "«" : hud.kind === "volume" ? "🔊" : hud.kind === "mute" ? "🔇" : hud.kind === "sleep" ? "⏾" : "☀"}
            </span>
            <span className="text-sm font-bold text-fox-300">{hud.value}</span>
          </div>
        </div>
      )}

      {/* Screen lock overlay */}
      {locked && (
        <div
          className="absolute inset-0 z-40 grid place-items-center bg-black/40 backdrop-blur-[1.5px]"
          onClick={(e) => {
            e.stopPropagation();
            unlockScreen();
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              unlockScreen();
            }}
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/70 px-5 py-3 text-sm font-bold text-white shadow-2xl backdrop-blur-xl transition hover:bg-black/85"
          >
            <LockOpen className="h-4.5 w-4.5 text-fox-300" /> Screen locked · tap to unlock
          </button>
        </div>
      )}

      {/* Top title bar */}
      {showControls && !locked && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 bg-gradient-to-b from-black/75 to-transparent px-4 pb-8 pt-3">
          <p className="line-clamp-1 text-sm font-semibold text-white/90">{title}</p>
          {current.language && current.language !== "Original" ? (
            <span className="rounded-full bg-fox-500/20 px-2 py-0.5 text-[10px] font-bold text-fox-300">{current.language}</span>
          ) : null}
        </div>
      )}

      {/* Controls */}
      {!locked && (
        <div
          className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-2.5 pt-8 transition-opacity duration-200 ${
            showControls ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          {/* Settings sheet */}
          {settingsOpen && (
            <div className="absolute bottom-[74px] right-3 z-30 w-72 max-w-[calc(100%-24px)] overflow-hidden rounded-2xl border border-white/10 bg-ink-850/95 p-2 shadow-2xl backdrop-blur-2xl">
              <div className="max-h-[min(56vh,360px)] space-y-3 overflow-y-auto pr-0.5">
                {settingsPlugins.map((p) => (
                  <div key={p.id}>{p.Panel ? <p.Panel ctx={ctx} /> : null}</div>
                ))}
              </div>
            </div>
          )}

          {/* Timeline with scrub preview */}
          <div
            ref={barRef}
            className="relative mb-2 h-5 w-full select-none"
            onPointerMove={onBarPointer}
            onPointerDown={onBarPointer}
            onPointerLeave={() => setPreview(null)}
          >
            <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-white/20">
              <div className="absolute inset-y-0 left-0 bg-white/30" style={{ width: `${bufferedPct}%` }} />
              <div className="absolute inset-y-0 left-0 bg-fox-400" style={{ width: `${progressPct}%` }} />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(currentTime, duration || 0)}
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

            {preview && scrubPreview && (
              <div
                className="pointer-events-none absolute bottom-6 z-30 -translate-x-1/2"
                style={{ left: `${Math.min(92, Math.max(8, preview.pct))}%` }}
              >
                <div className="overflow-hidden rounded-lg border border-white/15 bg-black shadow-xl">
                  <canvas ref={canvasRef} width={160} height={90} className="block h-[68px] w-[120px]" />
                </div>
                <p className="mx-auto mt-1 w-fit rounded bg-black/85 px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums text-white">
                  {fmt(preview.time)}
                </p>
              </div>
            )}
          </div>

          {/* Buttons row */}
          <div className="flex items-center gap-0.5 text-white sm:gap-1">
            <button type="button" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
              {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
            </button>
            <button type="button" onClick={() => seekBy(-10)} aria-label="Back 10 seconds" className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
              <RotateCcw className="h-4.5 w-4.5" />
            </button>
            <button type="button" onClick={() => seekBy(10)} aria-label="Forward 10 seconds" className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
              <RotateCw className="h-4.5 w-4.5" />
            </button>
            <button type="button" onClick={() => seekBy(-60)} aria-label="Back 1 minute" title="Back 1 minute" className="hidden h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 sm:grid">
              <ChevronsDown className="h-4.5 w-4.5" />
            </button>
            <button type="button" onClick={() => seekBy(60)} aria-label="Forward 1 minute" title="Forward 1 minute" className="hidden h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 sm:grid">
              <ChevronsUp className="h-4.5 w-4.5" />
            </button>

            <span className="ml-1 whitespace-nowrap text-[11px] font-semibold tabular-nums text-white/80 sm:text-xs">
              {fmt(currentTime)} / {fmt(duration)}
            </span>

            <div className="ml-auto flex items-center gap-0.5">
              {toolbarPlugins.map((p) => (
                <span key={p.id}>{p.Control ? <p.Control ctx={ctx} /> : null}</span>
              ))}
              <button
                type="button"
                onClick={() => changeVolume(muted ? 1 : 0)}
                aria-label={muted ? "Unmute" : "Mute"}
                className="hidden h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 sm:grid"
              >
                {muted || volume === 0 ? <VolumeX className="h-4.5 w-4.5" /> : <Volume2 className="h-4.5 w-4.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen((v) => {
                    const nextValue = !v;
                    if (nextValue) setShowControls(true);
                    return nextValue;
                  });
                }}
                aria-label="Player settings"
                className={`grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 ${settingsOpen ? "text-fox-400" : ""}`}
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
              {screenLockEnabled && (
                <button type="button" onClick={lockScreen} aria-label="Lock screen controls" title="Lock screen" className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
                  <Lock className="h-4.5 w-4.5" />
                </button>
              )}
              <button type="button" onClick={togglePip} aria-label="Picture in picture" className="hidden h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 sm:grid">
                <PictureInPicture2 className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={() => setMini((v) => !v)}
                aria-label={mini ? "Exit mini player" : "Mini player"}
                className={`grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10 ${mini ? "text-fox-400" : ""}`}
              >
                <span className="relative block h-4.5 w-4.5 rounded-[5px] border-2 border-current">
                  <span className="absolute bottom-0.5 right-0.5 h-1.5 w-1.5 rounded-[2px] bg-current" />
                </span>
              </button>
              <button type="button" onClick={toggleFullscreen} aria-label="Fullscreen" className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
                {fullscreen ? <Minimize className="h-4.5 w-4.5" /> : <Maximize className="h-4.5 w-4.5" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tiny unlock hint while locked and controls hidden */}
      {locked && !playing && (
        <span className="pointer-events-none absolute bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white/70">
          <Check className="mr-1 inline h-3 w-3 text-fox-300" />
          Playback is paused. Tap to unlock.
        </span>
      )}
    </div>
  );
}
