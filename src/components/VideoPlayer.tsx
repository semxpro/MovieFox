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
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { MovieSource, SubtitleTrack } from "@/lib/types";
import { getPlayerPlugins, type PlayerPluginContext } from "@/lib/player-plugins";
import "@/components/player/plugins";

type Props = {
  title: string;
  poster?: string | null;
  ambient?: string | null;
  sources: MovieSource[];
  sourceId: string;
  onSelectSource: (id: string) => void;
  subtitles?: SubtitleTrack[];
  onProgress?: (current: number, duration: number, ended?: boolean) => void;
  onTime?: (current: number) => void;
  autoPlay?: boolean;
  startAt?: number;
  features?: { scrubPreview?: boolean; screenLock?: boolean; autoNext?: boolean };
  next?: { label: string; title: string; poster?: string | null; onClick: () => void } | null;
  intro?: { start: number; end: number } | null;
  /** Guest gate: when blocked is true the player pauses and cannot resume until sign-in. */
  blocked?: boolean;
  blockedMessage?: string;
};

type Cue = { start: number; end: number; text: string };

function fmt(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return h > 0 ? `${h}:${mm}:${String(s).padStart(2, "0")}` : `${mm}:${String(s).padStart(2, "0")}`;
}

function parseTime(t: string) {
  const parts = t.trim().replace(",", ".").split(":").map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function parseVtt(text: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = text.replace(/\r/g, "").split(/\n\n+/);
  for (const b of blocks) {
    const lines = b.split("\n").filter(Boolean);
    const idx = lines.findIndex((l) => l.includes("-->"));
    if (idx < 0) continue;
    const [a, rest] = lines[idx].split("-->");
    const end = (rest || "").trim().split(/\s+/)[0];
    const body = lines.slice(idx + 1).join("\n").replace(/<[^>]+>/g, "");
    if (body) cues.push({ start: parseTime(a), end: parseTime(end), text: body });
  }
  return cues.sort((x, y) => x.start - y.start);
}

export default function VideoPlayer({
  title,
  poster,
  ambient,
  sources,
  sourceId,
  onSelectSource,
  subtitles = [],
  onProgress,
  onTime,
  autoPlay = true,
  startAt = 0,
  features,
  next = null,
  intro = null,
  blocked = false,
  blockedMessage,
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
  const gestureRef = useRef<HTMLDivElement>(null);

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProgressSent = useRef(0);
  const lastTimeSent = useRef(0);
  const lastTapRef = useRef<{ time: number; x: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; axis: "" | "seek" | "volume" | "brightness"; startTime: number; startVol: number; startBright: number; moved: boolean; seekTo: number } | null>(null);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const volumeRef = useRef(1);
  const mutedRef = useRef(false);
  const brightnessRef = useRef(1);
  const speedRef = useRef(1);
  const lockedRef = useRef(false);
  const settingsOpenRef = useRef(false);
  const minimisedRef = useRef(false);
  const loadedIdRef = useRef("");
  const pendingResumeRef = useRef<{ time: number; play: boolean } | null>(null);
  const initialResumeDoneRef = useRef(false);
  const subInitRef = useRef("");
  const previewFailedRef = useRef(false);
  const cancelNextRef = useRef(false);
  const audioRef = useRef<{ ctx: AudioContext; comp: DynamicsCompressorNode; gain: GainNode; src: MediaElementAudioSourceNode } | null>(null);
  const manualMiniRef = useRef(false);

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
  const [secondSubId, setSecondSubId] = useState<string | null>(null);
  const [subSize, setSubSize] = useState(22);
  const [subBg, setSubBg] = useState(0.55);
  const [subOffset, setSubOffset] = useState(0);
  const [nightMode, setNightMode] = useState(false);
  const [normalize, setNormalize] = useState(false);
  const [preview, setPreview] = useState<{ time: number; pct: number } | null>(null);
  const [dragSeek, setDragSeek] = useState<{ time: number; delta: number } | null>(null);
  const [hud, setHud] = useState<{ key: number; kind: string; value: string; pct?: number } | null>(null);
  const [cues1, setCues1] = useState<Cue[]>([]);
  const [cues2, setCues2] = useState<Cue[]>([]);
  const [nextIn, setNextIn] = useState<number | null>(null);

  currentTimeRef.current = currentTime;
  durationRef.current = duration;
  brightnessRef.current = brightness;
  volumeRef.current = volume;
  mutedRef.current = muted;
  speedRef.current = speed;
  lockedRef.current = locked;
  settingsOpenRef.current = settingsOpen;
  minimisedRef.current = mini;

  const plugins = useMemo(() => getPlayerPlugins(), []);
  const settingsPlugins = plugins.filter((p) => p.slot === "settings" && p.Panel);
  const toolbarPlugins = plugins.filter((p) => p.slot === "toolbar" && p.Control);

  const showHud = useCallback((kind: string, value: string, pct?: number) => {
    setHud({ key: Date.now(), kind, value, pct });
    if (hudTimer.current) clearTimeout(hudTimer.current);
    hudTimer.current = setTimeout(() => setHud(null), 900);
  }, []);

  /** One auto-hide timer for all controls. Never hides while paused, locked, settings or dragging. */
  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      const v = videoRef.current;
      if (!v || v.paused || lockedRef.current || settingsOpenRef.current || minimisedRef.current) return;
      if (dragRef.current) {
        scheduleHide();
        return;
      }
      setShowControls(false);
    }, 3200);
  }, []);

  const revealControls = useCallback(() => {
    if (lockedRef.current) return;
    setShowControls(true);
    scheduleHide();
  }, [scheduleHide]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || lockedRef.current) return;
    if (blocked) return;
    if (v.paused) v.play().catch(() => undefined);
    else v.pause();
    setShowControls(true);
  }, [blocked]);

  const seekTo = useCallback((t: number, hudText?: string) => {
    const v = videoRef.current;
    if (!v || lockedRef.current) return;
    const dur = Number.isFinite(v.duration) ? v.duration : 1e9;
    const target = Math.min(Math.max(0, t), dur);
    v.currentTime = target;
    setCurrentTime(target);
    if (hudText) showHud("seek", hudText);
    scheduleHide();
  }, [scheduleHide, showHud]);

  const seekBy = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v || lockedRef.current) return;
    const t = Math.min(Math.max(0, v.currentTime + delta), Number.isFinite(v.duration) ? v.duration : 1e9);
    v.currentTime = t;
    setCurrentTime(t);
    showHud(delta > 0 ? "forward" : "back", `${delta > 0 ? "+" : "−"}${Math.abs(delta) >= 60 ? `${Math.abs(delta) / 60} min` : `${Math.abs(delta)}s`}`);
    scheduleHide();
  }, [scheduleHide, showHud]);

  const changeVolume = useCallback((nextVol: number) => {
    const clamped = Math.min(1, Math.max(0, nextVol));
    const v = videoRef.current;
    volumeRef.current = clamped;
    setVolume(clamped);
    if (v) {
      v.volume = clamped;
      v.muted = clamped === 0;
    }
    mutedRef.current = clamped === 0;
    setMuted(clamped === 0);
    showHud(clamped === 0 ? "mute" : "volume", `${Math.round(clamped * 100)}%`, clamped * 100);
  }, [showHud]);

  const changeBrightness = useCallback((nextBright: number) => {
    const clamped = Math.min(1.5, Math.max(0.25, nextBright));
    brightnessRef.current = clamped;
    setBrightness(clamped);
    showHud("brightness", `${Math.round(clamped * 100)}%`, ((clamped - 0.25) / 1.25) * 100);
  }, [showHud]);

  const applySpeed = useCallback((s: number) => {
    speedRef.current = s;
    setSpeed(s);
    if (videoRef.current) videoRef.current.playbackRate = s;
  }, []);

  const setSleepMinutes = useCallback((minutes: number | null) => {
    if (minutes == null) {
      setSleepAt(null);
      showHud("sleep", "Off");
    } else {
      setSleepAt(Date.now() + minutes * 60000);
      showHud("sleep", `${minutes} min`);
    }
  }, [showHud]);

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
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  const unlockScreen = useCallback(() => {
    lockedRef.current = false;
    setLocked(false);
    setShowControls(true);
    scheduleHide();
  }, [scheduleHide]);

  // Pause when the guest gate blocks playback.
  useEffect(() => {
    if (blocked) {
      videoRef.current?.pause();
      setShowControls(true);
    }
  }, [blocked]);

  // Switching the source keeps the position and playing state.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !current) return;
    if (loadedIdRef.current === current.id) return;
    const hadSource = loadedIdRef.current !== "";
    if (hadSource) pendingResumeRef.current = { time: v.currentTime || currentTimeRef.current, play: !v.paused && !v.ended };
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
    setSecondSubId(null);
  }, [tracksKey, tracks]);

  // Load + parse subtitle cues (custom overlay supports dual subtitles and styling).
  useEffect(() => {
    let alive = true;
    const id = activeSubId;
    if (!id) {
      setCues1([]);
      return;
    }
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    fetch(t.url)
      .then((r) => r.text())
      .then((text) => {
        if (alive) setCues1(parseVtt(text));
      })
      .catch(() => {
        if (alive) setCues1([]);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubId, tracksKey]);

  useEffect(() => {
    let alive = true;
    const id = secondSubId;
    if (!id || id === activeSubId) {
      setCues2([]);
      return;
    }
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    fetch(t.url)
      .then((r) => r.text())
      .then((text) => {
        if (alive) setCues2(parseVtt(text));
      })
      .catch(() => {
        if (alive) setCues2([]);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondSubId, activeSubId, tracksKey]);

  // Audio processing: night mode + normalization through Web Audio (same-origin proxy, no CORS issue).
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const enabled = nightMode || normalize;
    if (!enabled) {
      if (audioRef.current) {
        audioRef.current.comp.threshold.value = 0;
        audioRef.current.comp.ratio.value = 1;
        audioRef.current.comp.knee.value = 0;
        audioRef.current.gain.gain.value = 1;
      }
      return;
    }
    try {
      if (!audioRef.current) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AC();
        const src = ctx.createMediaElementSource(v);
        const comp = ctx.createDynamicsCompressor();
        const gain = ctx.createGain();
        src.connect(comp);
        comp.connect(gain);
        gain.connect(ctx.destination);
        audioRef.current = { ctx, comp, gain, src };
      }
      const { ctx, comp, gain } = audioRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      if (nightMode) {
        comp.threshold.value = -36;
        comp.knee.value = 24;
        comp.ratio.value = 12;
        comp.attack.value = 0.003;
        comp.release.value = 0.25;
        gain.gain.value = 1.7;
      } else {
        comp.threshold.value = -24;
        comp.knee.value = 20;
        comp.ratio.value = 4;
        comp.attack.value = 0.005;
        comp.release.value = 0.25;
        gain.gain.value = 1.9;
      }
    } catch {
      // Web Audio not available: ignore, playback continues normally.
    }
  }, [nightMode, normalize]);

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

  // Mini-player when the player scrolls out of view while playing.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        if (!e) return;
        const v = videoRef.current;
        if (!e.isIntersecting && v && !v.paused && !document.fullscreenElement && !manualMiniRef.current) setMini(true);
      },
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === "Escape") {
        if (settingsOpenRef.current) setSettingsOpen(false);
        return;
      }
      if (lockedRef.current) return;
      if (e.code === "Space" || e.key === "k") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight") seekBy(5);
      else if (e.key === "ArrowLeft") seekBy(-5);
      else if (e.key === "PageUp") seekBy(60);
      else if (e.key === "PageDown") seekBy(-60);
      else if (e.key === "ArrowUp") {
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
  }, [changeVolume, lockScreen, screenLockEnabled, seekBy, toggleFullscreen, togglePlay]);

  // Wheel: right side = volume, left side = brightness, locked blocks it.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (lockedRef.current) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const dir = e.deltaY < 0 ? 1 : -1;
      if (x >= 0.5) changeVolume(volumeRef.current + dir * 0.05);
      else changeBrightness(brightnessRef.current + dir * 0.05);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [changeBrightness, changeVolume]);

  useEffect(() => {
    return () => {
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      if (hudTimer.current) clearTimeout(hudTimer.current);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  // ----- Gesture layer: drag volume (right) / brightness (left) / seek (horizontal), double-tap seek -----
  function onGestureDown(e: React.PointerEvent<HTMLDivElement>) {
    if (lockedRef.current) return;
    const el = wrapRef.current;
    if (!el) return;
    try {
      gestureRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      axis: "",
      startTime: videoRef.current?.currentTime ?? 0,
      startVol: volumeRef.current,
      startBright: brightnessRef.current,
      moved: false,
      seekTo: videoRef.current?.currentTime ?? 0,
    };
  }

  function onGestureMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || lockedRef.current) return;
    const el = wrapRef.current;
    if (!el) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.axis) {
      if (Math.abs(dx) < 14 && Math.abs(dy) < 14) return;
      d.moved = true;
      const rect = el.getBoundingClientRect();
      const relX = (d.x - rect.left) / rect.width;
      if (Math.abs(dx) > Math.abs(dy)) d.axis = "seek";
      else d.axis = relX < 0.4 ? "brightness" : "volume";
    }
    if (d.axis === "seek") {
      const dur = durationRef.current || 0;
      const rect = el.getBoundingClientRect();
      const delta = (dx / rect.width) * Math.min(dur || 120, 240);
      const target = Math.max(0, Math.min(dur || d.startTime, d.startTime + delta));
      d.seekTo = target;
      setDragSeek({ time: target, delta });
    } else if (d.axis === "volume") {
      changeVolume(d.startVol - dy / 180);
    } else if (d.axis === "brightness") {
      changeBrightness(d.startBright - dy / 180);
    }
  }

  function onGestureUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    dragRef.current = null;
    try {
      gestureRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (lockedRef.current) return;
    if (d && d.moved) {
      if (d.axis === "seek") {
        seekTo(d.seekTo, fmt(d.seekTo));
        setDragSeek(null);
      }
      scheduleHide();
      return;
    }
    // Tap / double-tap
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const now = Date.now();
    const last = lastTapRef.current;
    if (last && now - last.time < 320 && Math.abs(x - last.x) < 0.35) {
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      lastTapRef.current = null;
      if (x < 0.35) seekBy(-10);
      else if (x > 0.65) seekBy(10);
      else togglePlay();
      return;
    }
    lastTapRef.current = { time: now, x };
    if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
    singleTapTimer.current = setTimeout(() => {
      if (lockedRef.current) return;
      setShowControls((v) => {
        const nv = !v;
        if (nv) scheduleHide();
        else if (!settingsOpenRef.current) setSettingsOpen(false);
        return nv;
      });
    }, 230);
  }

  function onLoadedMetadata() {
    const v = videoRef.current;
    if (!v) return;
    setDuration(Number.isFinite(v.duration) ? v.duration : 0);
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
      if (pending.play && !blocked) v.play().catch(() => setShowControls(true));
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
    if (autoPlay && !blocked) v.play().catch(() => setShowControls(true));
  }

  function onTimeUpdate() {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    setCurrentTime(t);
    if (v.buffered.length) {
      try {
        setBuffered(v.buffered.end(v.buffered.length - 1));
      } catch {
        // ignore
      }
    }
    if (onProgress && Math.abs(t - lastProgressSent.current) > 5) {
      lastProgressSent.current = t;
      onProgress(t, v.duration || 0);
    }
    if (onTime && Math.abs(t - lastTimeSent.current) > 0.8) {
      lastTimeSent.current = t;
      onTime(t);
    }
    if (autoNext && next && !cancelNextRef.current && Number.isFinite(v.duration) && v.duration > 0) {
      const left = v.duration - t;
      if (left <= 10 && left > 0.1) setNextIn(Math.max(1, Math.ceil(left)));
      else if (left > 10 && nextIn != null) setNextIn(null);
    } else if (nextIn != null) setNextIn(null);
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
    } else if (!pv.seeking) drawPreview();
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
  const subTime = currentTime - subOffset;
  const activeCues1 = cues1.filter((c) => subTime >= c.start && subTime <= c.end);
  const activeCues2 = cues2.filter((c) => subTime >= c.start && subTime <= c.end);
  const showIntro = Boolean(intro && intro.end > intro.start && currentTime >= intro.start - 0.5 && currentTime < intro.end - 1);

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
    volume,
    setVolume: changeVolume,
    brightness,
    setBrightness: changeBrightness,
    nightMode,
    setNightMode,
    normalize,
    setNormalize,
    subSize,
    setSubSize,
    subBg,
    setSubBg,
    subOffset,
    setSubOffset,
    secondSubId,
    setSecondSubId,
    sources: sources.map((s) => ({ id: s.id, label: s.label, url: s.url, language: s.language || "Original", quality: s.quality })),
    sourceId: current?.id ?? "",
    selectSource: (id) => {
      if (id !== current?.id) onSelectSource(id);
    },
    subtitles: tracks.map((t) => ({ id: t.id, label: t.label, language: t.language, url: t.url })),
    activeSubtitleId: activeSubId,
    selectSubtitle: (id) => setActiveSubId(id),
    next: autoNext && next ? { label: `Next: ${next.title}`, onClick: () => { cancelNextRef.current = false; next.onClick(); } } : null,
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
    <div ref={wrapRef} className={mini ? "fixed bottom-24 right-3 z-[70] aspect-video w-[min(360px,calc(100vw-24px))]" : "relative w-full"}>
      {/* Ambient poster glow */}
      {!mini && (ambient || poster) && (
        <div aria-hidden className="pointer-events-none absolute -inset-3 -z-10 overflow-hidden rounded-[34px] opacity-60 blur-3xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={(ambient || poster) as string} alt="" className="h-full w-full scale-110 object-cover" />
          <div className="absolute inset-0 bg-ink-950/55" />
        </div>
      )}

      <div
        className={
          mini
            ? "relative h-full w-full overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_20px_60px_-10px_rgba(0,0,0,0.9)]"
            : "relative aspect-video w-full select-none overflow-hidden rounded-[26px] border border-white/10 bg-black shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)]"
        }
        onMouseMove={revealControls}
        onContextMenu={(e) => e.preventDefault()}
      >
        <video
          ref={videoRef}
          src={current.url}
          poster={poster ?? undefined}
          playsInline
          preload="metadata"
          controlsList="nodownload noremoteplayback noplaybackrate"
          disablePictureInPicture
          disableRemotePlayback
          className="pointer-events-none h-full w-full transition-transform duration-200"
          style={{ filter: `brightness(${brightness})`, objectFit: fit, transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined }}
          onLoadedMetadata={onLoadedMetadata}
          onTimeUpdate={onTimeUpdate}
          onPlay={() => {
            setPlaying(true);
            setLoading(false);
            scheduleHide();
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
            setNextIn(null);
            onProgress?.(videoRef.current?.duration ?? 0, videoRef.current?.duration ?? 0, true);
            if (autoNext && next && !cancelNextRef.current) {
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
        />

        {/* Hidden helper video for scrub preview frames */}
        {scrubPreview && (
          <video
            ref={previewVideoRef}
            src={current.url}
            muted
            playsInline
            preload="metadata"
            className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0"
            onSeeked={drawPreview}
            onLoadedData={drawPreview}
          />
        )}

        {/* Subtitle overlay (custom; dual tracks, font size, background, offset) */}
        {!locked && (activeCues1.length > 0 || activeCues2.length > 0) && (
          <div className={`pointer-events-none absolute inset-x-3 z-[8] flex flex-col items-center gap-1 text-center ${showControls ? "bottom-20" : "bottom-8"}`}>
            {activeCues1.map((c, i) => (
              <span key={`a${i}`} className="max-w-[92%] rounded-lg px-2 py-0.5 font-semibold leading-snug text-white" style={{ fontSize: subSize, background: `rgba(0,0,0,${subBg})`, textShadow: "0 1px 2px rgba(0,0,0,0.9)" }}>
                {c.text}
              </span>
            ))}
            {activeCues2.map((c, i) => (
              <span key={`b${i}`} className="max-w-[92%] rounded-lg px-2 py-0.5 font-semibold italic leading-snug text-fox-200" style={{ fontSize: Math.max(12, subSize - 3), background: `rgba(0,0,0,${subBg})`, textShadow: "0 1px 2px rgba(0,0,0,0.9)" }}>
                {c.text}
              </span>
            ))}
          </div>
        )}

        {/* Gesture layer (single / double tap, drag seek, drag volume + brightness) */}
        {!locked && !blocked && (
          <div
            ref={gestureRef}
            className="absolute inset-0 z-[6] touch-none"
            onPointerDown={onGestureDown}
            onPointerMove={onGestureMove}
            onPointerUp={onGestureUp}
            onPointerCancel={() => { dragRef.current = null; setDragSeek(null); }}
          />
        )}

        {/* Drag seek indicator */}
        {dragSeek && !locked && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-black/75 px-5 py-3 text-center backdrop-blur">
            <p className="font-display text-2xl font-extrabold text-white">{fmt(dragSeek.time)}</p>
            <p className="text-xs font-bold text-fox-300">{dragSeek.delta >= 0 ? "+" : "−"}{Math.abs(Math.round(dragSeek.delta))}s</p>
          </div>
        )}

        {loading && !locked && (
          <div className="pointer-events-none absolute inset-0 z-[9] grid place-items-center">
            <span className="h-11 w-11 animate-spin rounded-full border-[3px] border-white/20 border-t-fox-400" />
          </div>
        )}

        {/* Blocked (guest gate) overlay */}
        {blocked && !locked && (
          <div className="absolute inset-0 z-30 grid place-items-center bg-black/75 px-4 text-center backdrop-blur-sm">
            <div>
              <p className="font-display text-lg font-extrabold text-white">{blockedMessage || "Sign in for watching movie"}</p>
              <p className="mt-1 text-xs text-white/60">Create a free account to keep watching and save your progress on every device.</p>
            </div>
          </div>
        )}

        {!playing && !loading && !locked && !blocked && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play"
            className="absolute left-1/2 top-1/2 z-10 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-fox-500 text-ink-950 shadow-[0_0_0_10px_rgba(0,224,122,0.18)] transition hover:scale-105"
          >
            <Play className="ml-1 h-7 w-7 fill-ink-950" />
          </button>
        )}

        {/* HUD with slider bar for volume / brightness */}
        {hud && !locked && (
          <div key={hud.key} className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 animate-pop">
            <div className="flex min-w-[92px] flex-col items-center gap-1 rounded-2xl bg-black/70 px-4 py-3 backdrop-blur">
              <span className="text-base">
                {hud.kind === "forward" || hud.kind === "seek" ? "»" : hud.kind === "back" ? "«" : hud.kind === "volume" ? "🔊" : hud.kind === "mute" ? "🔇" : hud.kind === "sleep" ? "⏾" : "☀"}
              </span>
              <span className="text-sm font-bold text-fox-300">{hud.value}</span>
              {typeof hud.pct === "number" && (
                <span className="mt-0.5 h-1 w-20 overflow-hidden rounded-full bg-white/20">
                  <span className="block h-full rounded-full bg-fox-400" style={{ width: `${Math.min(100, Math.max(0, hud.pct))}%` }} />
                </span>
              )}
            </div>
          </div>
        )}

        {/* Screen lock overlay: blocks every tap and gesture; only the unlock button works */}
        {locked && (
          <div
            className="absolute inset-0 z-40 grid touch-none place-items-center bg-black/30"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                unlockScreen();
              }}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/75 px-5 py-3 text-sm font-bold text-white shadow-2xl backdrop-blur-xl transition hover:bg-black/90 active:scale-95"
            >
              <LockOpen className="h-4.5 w-4.5 text-fox-300" /> Screen locked · tap to unlock
            </button>
          </div>
        )}

        {/* Top title bar + skip intro */}
        {showControls && !locked && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 bg-gradient-to-b from-black/75 to-transparent px-4 pb-8 pt-3">
            <p className="line-clamp-1 text-sm font-semibold text-white/90">{title}</p>
            {current.language && current.language !== "Original" ? (
              <span className="rounded-full bg-fox-500/20 px-2 py-0.5 text-[10px] font-bold text-fox-300">{current.language}</span>
            ) : null}
            {showIntro && intro && (
              <button
                type="button"
                onClick={() => seekTo(intro.end)}
                className="pointer-events-auto ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-black/70 px-4 text-xs font-extrabold text-white backdrop-blur transition hover:bg-black/90"
              >
                <SkipForward className="h-3.5 w-3.5 text-fox-300" /> Skip intro
              </button>
            )}
          </div>
        )}

        {/* Next episode countdown */}
        {nextIn != null && next && autoNext && !locked && !blocked && (
          <div className="absolute bottom-20 right-3 z-30 w-64 overflow-hidden rounded-2xl border border-white/15 bg-ink-900/95 p-3 shadow-2xl backdrop-blur-xl">
            <p className="text-[11px] font-bold uppercase tracking-wider text-fox-400">Up next in {nextIn}s</p>
            <p className="mt-0.5 line-clamp-2 text-sm font-bold text-white">{next.title}</p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => { cancelNextRef.current = false; setNextIn(null); next.onClick(); }} className="h-8 flex-1 rounded-lg bg-fox-500 text-xs font-extrabold text-ink-950">
                Play now
              </button>
              <button type="button" onClick={() => { cancelNextRef.current = true; setNextIn(null); }} className="h-8 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-bold text-white/80">
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Mini expand button */}
        {mini && (
          <button type="button" onClick={() => { setMini(false); manualMiniRef.current = false; revealControls(); }} className="absolute left-2 top-2 z-30 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
            Expand
          </button>
        )}

        {/* Controls */}
        {!locked && (
          <div
            className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-2.5 pt-8 transition-opacity duration-200 ${showControls && !mini ? "opacity-100" : mini ? "pointer-events-none opacity-0" : "pointer-events-none opacity-0"}`}
          >
            {settingsOpen && (
              <div className="absolute bottom-[74px] right-3 z-30 w-72 max-w-[calc(100%-24px)] overflow-hidden rounded-2xl border border-white/10 bg-ink-850/95 p-2 shadow-2xl backdrop-blur-2xl">
                <div className="max-h-[min(58vh,380px)] space-y-3 overflow-y-auto pr-0.5">
                  {settingsPlugins.map((p) => (
                    <div key={p.id}>{p.Panel ? <p.Panel ctx={ctx} /> : null}</div>
                  ))}
                </div>
              </div>
            )}

            <div ref={barRef} className="relative mb-2 h-5 w-full select-none" onPointerMove={onBarPointer} onPointerDown={onBarPointer} onPointerLeave={() => setPreview(null)}>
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
                  const t = Number(e.target.value);
                  if (videoRef.current) videoRef.current.currentTime = t;
                  setCurrentTime(t);
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
              <span className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fox-400 shadow" style={{ left: `${progressPct}%` }} />
              {preview && scrubPreview && (
                <div className="pointer-events-none absolute bottom-6 z-30 -translate-x-1/2" style={{ left: `${Math.min(92, Math.max(8, preview.pct))}%` }}>
                  <div className="overflow-hidden rounded-lg border border-white/15 bg-black shadow-xl">
                    <canvas ref={canvasRef} width={160} height={90} className="block h-[68px] w-[120px]" />
                  </div>
                  <p className="mx-auto mt-1 w-fit rounded bg-black/85 px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums text-white">{fmt(preview.time)}</p>
                </div>
              )}
            </div>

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
                <button type="button" onClick={() => changeVolume(muted || volume === 0 ? 1 : 0)} aria-label={muted ? "Unmute" : "Mute"} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
                  {muted || volume === 0 ? <VolumeX className="h-4.5 w-4.5" /> : <Volume2 className="h-4.5 w-4.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen((v) => {
                      const nv = !v;
                      if (nv) setShowControls(true);
                      return nv;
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
                <button
                  type="button"
                  onClick={() => {
                    const nv = !mini;
                    manualMiniRef.current = nv;
                    setMini(nv);
                  }}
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

        {locked && !playing && (
          <span className="pointer-events-none absolute bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white/70">
            <Check className="mr-1 inline h-3 w-3 text-fox-300" /> Playback is paused. Tap to unlock.
          </span>
        )}
      </div>
    </div>
  );
}
