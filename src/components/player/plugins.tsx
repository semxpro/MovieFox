"use client";

import { Check, Gauge, Monitor, Moon, Subtitles, SunMoon, Timer, Volume2, SkipForward, Languages } from "lucide-react";
import { registerPlayerPlugin, type PlayerPlugin, type PlayerPluginContext } from "@/lib/player-plugins";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const ZOOMS = [100, 110, 125, 150];
const SLEEP_OPTIONS = [15, 30, 45, 60];

function SectionTitle({ icon: Icon, children }: { icon: PlayerPlugin["icon"]; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
      <Icon className="h-3 w-3" /> {children}
    </p>
  );
}

function Row({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition hover:bg-white/10 ${active ? "text-fox-300" : "text-white/85"}`}
    >
      {children}
      {active ? <Check className="h-4 w-4 shrink-0 text-fox-400" /> : null}
    </button>
  );
}

const audioPlugin: PlayerPlugin = {
  id: "audio",
  label: "Audio & quality",
  icon: Volume2,
  slot: "settings",
  Panel: ({ ctx }: { ctx: PlayerPluginContext }) => (
    <div>
      <SectionTitle icon={Volume2}>Audio / quality (auto picks a lighter file on slow networks)</SectionTitle>
      {ctx.sources.map((s) => (
        <Row key={s.id} active={s.id === ctx.sourceId} onClick={() => { ctx.selectSource(s.id); ctx.closeSettings(); }}>
          <span>
            {s.language || "Original"}
            <span className="ml-2 text-[11px] font-medium text-white/40">{[s.label, s.quality].filter(Boolean).join(" · ")}</span>
          </span>
        </Row>
      ))}
    </div>
  ),
};

const subtitlePlugin: PlayerPlugin = {
  id: "subtitles",
  label: "Subtitles",
  icon: Subtitles,
  slot: "settings",
  Panel: ({ ctx }: { ctx: PlayerPluginContext }) => (
    <div className="space-y-1">
      <SectionTitle icon={Subtitles}>Primary subtitle</SectionTitle>
      <Row active={ctx.activeSubtitleId === null} onClick={() => ctx.selectSubtitle(null)}>Off</Row>
      {ctx.subtitles.map((s) => (
        <Row key={s.id} active={ctx.activeSubtitleId === s.id} onClick={() => ctx.selectSubtitle(s.id)}>{s.label}</Row>
      ))}
      <SectionTitle icon={Subtitles}>Secondary subtitle (dual)</SectionTitle>
      <Row active={ctx.secondSubId === null} onClick={() => ctx.setSecondSubId(null)}>Off</Row>
      {ctx.subtitles.filter((s) => s.id !== ctx.activeSubtitleId).map((s) => (
        <Row key={s.id} active={ctx.secondSubId === s.id} onClick={() => ctx.setSecondSubId(s.id)}>{s.label}</Row>
      ))}
      <div className="grid grid-cols-2 gap-2 px-2 pt-1">
        <label className="text-[10px] font-bold uppercase tracking-wider text-white/45">
          Font size
          <input type="range" min={14} max={40} value={ctx.subSize} onChange={(e) => ctx.setSubSize(Number(e.target.value))} className="mt-1 w-full accent-fox-400" />
        </label>
        <label className="text-[10px] font-bold uppercase tracking-wider text-white/45">
          Background
          <input type="range" min={0} max={100} value={Math.round(ctx.subBg * 100)} onChange={(e) => ctx.setSubBg(Number(e.target.value) / 100)} className="mt-1 w-full accent-fox-400" />
        </label>
        <label className="col-span-2 text-[10px] font-bold uppercase tracking-wider text-white/45">
          Sync offset: {ctx.subOffset > 0 ? "+" : ""}{ctx.subOffset.toFixed(1)}s
          <input type="range" min={-5} max={5} step={0.1} value={ctx.subOffset} onChange={(e) => ctx.setSubOffset(Number(e.target.value))} className="mt-1 w-full accent-fox-400" />
        </label>
      </div>
    </div>
  ),
};

const soundPlugin: PlayerPlugin = {
  id: "sound",
  label: "Volume, brightness & night mode",
  icon: SunMoon,
  slot: "settings",
  Panel: ({ ctx }: { ctx: PlayerPluginContext }) => (
    <div className="space-y-1">
      <SectionTitle icon={Volume2}>Volume</SectionTitle>
      <div className="px-3 pb-1">
        <input type="range" min={0} max={1} step={0.02} value={ctx.volume} onChange={(e) => ctx.setVolume(Number(e.target.value))} className="w-full accent-fox-400" aria-label="Volume" />
      </div>
      <SectionTitle icon={SunMoon}>Brightness</SectionTitle>
      <div className="px-3 pb-1">
        <input type="range" min={0.25} max={1.5} step={0.05} value={ctx.brightness} onChange={(e) => ctx.setBrightness(Number(e.target.value))} className="w-full accent-fox-400" aria-label="Brightness" />
      </div>
      <button type="button" onClick={() => ctx.setNightMode(!ctx.nightMode)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-white/85 hover:bg-white/10">
        <span className="inline-flex items-center gap-1.5"><Moon className="h-3.5 w-3.5" /> Night mode (soft loud sounds)</span>
        {ctx.nightMode ? <Check className="h-4 w-4 text-fox-400" /> : null}
      </button>
      <button type="button" onClick={() => ctx.setNormalize(!ctx.normalize)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-white/85 hover:bg-white/10">
        <span>Audio normalization (clear dialogue)</span>
        {ctx.normalize ? <Check className="h-4 w-4 text-fox-400" /> : null}
      </button>
    </div>
  ),
};

const speedPlugin: PlayerPlugin = {
  id: "speed",
  label: "Playback speed",
  icon: Gauge,
  slot: "settings",
  Panel: ({ ctx }: { ctx: PlayerPluginContext }) => (
    <div>
      <SectionTitle icon={Gauge}>Playback speed</SectionTitle>
      <div className="flex flex-wrap gap-1.5 px-2 pb-1">
        {SPEEDS.map((s) => (
          <button key={s} type="button" onClick={() => ctx.setSpeed(s)} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${ctx.speed === s ? "bg-fox-500 text-ink-950" : "bg-white/10 text-white/75 hover:bg-white/20"}`}>
            {s}x
          </button>
        ))}
      </div>
    </div>
  ),
};

const zoomPlugin: PlayerPlugin = {
  id: "zoom",
  label: "Aspect & zoom",
  icon: Monitor,
  slot: "settings",
  Panel: ({ ctx }: { ctx: PlayerPluginContext }) => (
    <div>
      <SectionTitle icon={Monitor}>Aspect &amp; zoom</SectionTitle>
      <div className="flex flex-wrap gap-1.5 px-2 pb-2">
        {(["contain", "cover"] as const).map((f) => (
          <button key={f} type="button" onClick={() => ctx.setFit(f)} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold capitalize transition ${ctx.fit === f ? "bg-fox-500 text-ink-950" : "bg-white/10 text-white/75 hover:bg-white/20"}`}>
            {f === "contain" ? "Fit" : "Fill"}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5 px-2 pb-1">
        {ZOOMS.map((z) => (
          <button key={z} type="button" onClick={() => ctx.setZoom(z)} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${ctx.zoom === z ? "bg-fox-500 text-ink-950" : "bg-white/10 text-white/75 hover:bg-white/20"}`}>
            {z}%
          </button>
        ))}
      </div>
    </div>
  ),
};

const sleepPlugin: PlayerPlugin = {
  id: "sleep",
  label: "Sleep timer",
  icon: Timer,
  slot: "settings",
  Panel: ({ ctx }: { ctx: PlayerPluginContext }) => {
    const remaining = ctx.sleepAt ? Math.max(0, Math.ceil((ctx.sleepAt - Date.now()) / 60000)) : null;
    return (
      <div>
        <SectionTitle icon={Timer}>Sleep timer{remaining != null ? ` · ${remaining} min left` : ""}</SectionTitle>
        <div className="flex flex-wrap gap-1.5 px-2 pb-1">
          <button type="button" onClick={() => ctx.setSleepMinutes(null)} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${ctx.sleepAt == null ? "bg-fox-500 text-ink-950" : "bg-white/10 text-white/75 hover:bg-white/20"}`}>
            Off
          </button>
          {SLEEP_OPTIONS.map((m) => (
            <button key={m} type="button" onClick={() => ctx.setSleepMinutes(m)} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white/75 transition hover:bg-white/20">
              {m} min
            </button>
          ))}
        </div>
      </div>
    );
  },
};

const nextPlugin: PlayerPlugin = {
  id: "next-episode",
  label: "Next episode",
  icon: SkipForward,
  slot: "toolbar",
  Control: ({ ctx }: { ctx: PlayerPluginContext }) =>
    ctx.next ? (
      <button type="button" onClick={() => { ctx.closeSettings(); ctx.next?.onClick(); }} aria-label={ctx.next.label} title={ctx.next.label} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/10">
        <SkipForward className="h-4.5 w-4.5" />
      </button>
    ) : null,
};

const dualLabel: PlayerPlugin = {
  id: "dual-sub-indicator",
  label: "Dual subtitles",
  icon: Languages,
  slot: "settings",
};

[audioPlugin, subtitlePlugin, soundPlugin, speedPlugin, zoomPlugin, sleepPlugin, nextPlugin, dualLabel].forEach(registerPlayerPlugin);
