"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Copy, Crown, Play, Users } from "lucide-react";

type RoomState = {
  room: { code: string; position_seconds: number; playing: boolean; updated_at: string; is_host: boolean };
  movie: { id: string; slug: string; title: string; poster_url: string | null; backdrop_url: string | null } | null;
  stream_url: string;
  signed_in: boolean;
};

export default function PartyClient({ code }: { code: string }) {
  const [state, setState] = useState<RoomState | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isHostRef = useRef(false);
  const lastSyncRef = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/party?code=${encodeURIComponent(code)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Room not found.");
        return;
      }
      isHostRef.current = Boolean(json.room?.is_host);
      setState(json as RoomState);
    } catch {
      // keep old state
    }
  }, [code]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
  }, [load]);

  // Guests follow the host's playback position and play/pause state.
  useEffect(() => {
    const v = videoRef.current;
    const room = state?.room;
    if (!v || !room || room.is_host) return;
    const target = Number(room.position_seconds || 0) + (room.playing ? Math.max(0, (Date.now() - new Date(room.updated_at).getTime()) / 1000) : 0);
    if (Math.abs(v.currentTime - target) > 2.5) {
      try {
        v.currentTime = target;
      } catch {
        // ignore
      }
    }
    if (room.playing && v.paused) v.play().catch(() => undefined);
    if (!room.playing && !v.paused) v.pause();
  }, [state]);

  async function sync(playing: boolean) {
    const v = videoRef.current;
    if (!v || !state?.room.is_host) return;
    const now = Date.now();
    if (now - lastSyncRef.current < 800 && playing) return;
    lastSyncRef.current = now;
    await fetch("/api/party", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync", code: state.room.code, position: v.currentTime, playing }),
    }).catch(() => undefined);
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-4 pb-36 pt-16 text-center">
        <p className="font-display text-xl font-bold">{error}</p>
        <Link href="/" className="fox-gradient mt-5 inline-flex h-11 items-center rounded-full px-6 text-sm font-extrabold text-ink-950">Back to home</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-36 pt-5 sm:px-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">
            <Users className="h-3.5 w-3.5" /> Watch party
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight">{state?.movie?.title || "Loading room…"}</h1>
          <p className="mt-0.5 text-xs text-white/50">Room code: <span className="font-mono font-bold tracking-widest text-fox-300">{code}</span> · {state?.room.is_host ? "You are the host" : "You are following the host"}</p>
        </div>
        <button type="button" onClick={copyInvite} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-4 text-xs font-bold text-white/80 transition hover:bg-white/10 active:scale-95">
          <Copy className="h-3.5 w-3.5" /> {copied ? "Invite copied" : "Copy invite link"}
        </button>
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-[26px] border border-white/10 bg-black">
        {state?.stream_url ? (
          <video
            ref={videoRef}
            src={state.stream_url}
            poster={state.movie?.backdrop_url || state.movie?.poster_url || undefined}
            playsInline
            controls={Boolean(state.room.is_host)}
            controlsList="nodownload noremoteplayback"
            disablePictureInPicture
            disableRemotePlayback
            onContextMenu={(e) => e.preventDefault()}
            className="h-full w-full"
            onPlay={() => void sync(true)}
            onPause={() => void sync(false)}
            onSeeked={() => void sync(!videoRef.current?.paused)}
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-sm text-white/45">This room has no playable source yet.</div>
        )}
      </div>

      {state?.room.is_host ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-fox-300">
          <Crown className="h-3.5 w-3.5" /> Your play, pause and seek actions are sent to everyone in the room.
        </p>
      ) : (
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white/50">
          <Play className="h-3.5 w-3.5" /> The room follows the host. Ask the host to create a new room to control playback.
        </p>
      )}

      {state?.movie && (
        <Link href={`/watch/${state.movie.slug}`} className="mt-4 inline-flex text-xs font-bold text-fox-400 hover:text-fox-300">Watch solo instead →</Link>
      )}
    </div>
  );
}
