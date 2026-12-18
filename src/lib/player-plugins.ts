import type { ComponentType } from "react";

export type PlayerSourceItem = {
  id: string;
  label: string;
  url: string;
  language: string;
  quality: string | null;
};

export type PlayerSubtitleItem = {
  id: string;
  label: string;
  language: string;
  url: string;
};

/** Shared state and actions passed to every player plugin. */
export type PlayerPluginContext = {
  playing: boolean;
  currentTime: number;
  duration: number;
  speed: number;
  setSpeed: (speed: number) => void;
  fit: "contain" | "cover";
  setFit: (fit: "contain" | "cover") => void;
  zoom: number;
  setZoom: (zoom: number) => void;
  sleepAt: number | null;
  setSleepMinutes: (minutes: number | null) => void;
  volume: number;
  setVolume: (v: number) => void;
  brightness: number;
  setBrightness: (b: number) => void;
  nightMode: boolean;
  setNightMode: (v: boolean) => void;
  normalize: boolean;
  setNormalize: (v: boolean) => void;
  subSize: number;
  setSubSize: (n: number) => void;
  subBg: number;
  setSubBg: (n: number) => void;
  subOffset: number;
  setSubOffset: (n: number) => void;
  secondSubId: string | null;
  setSecondSubId: (id: string | null) => void;
  sources: PlayerSourceItem[];
  sourceId: string;
  selectSource: (id: string) => void;
  subtitles: PlayerSubtitleItem[];
  activeSubtitleId: string | null;
  selectSubtitle: (id: string | null) => void;
  next: { label: string; onClick: () => void } | null;
  closeSettings: () => void;
  pause: () => void;
};

export type PlayerPlugin = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  slot: "settings" | "toolbar";
  Panel?: ComponentType<{ ctx: PlayerPluginContext }>;
  Control?: ComponentType<{ ctx: PlayerPluginContext }>;
};

const registry = new Map<string, PlayerPlugin>();

export function registerPlayerPlugin(plugin: PlayerPlugin) {
  registry.set(plugin.id, plugin);
}

export function unregisterPlayerPlugin(id: string) {
  registry.delete(id);
}

export function getPlayerPlugins(): PlayerPlugin[] {
  return Array.from(registry.values());
}
