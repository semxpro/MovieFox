import { cache } from "react";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { Announcement, BackgroundPreset, FeatureFlags, SiteConfig } from "@/lib/types";

export const DEFAULT_FEATURES: FeatureFlags = {
  showHero: true,
  showPromoBanners: true,
  showBrowse: true,
  showShorts: true,
  showSeries: true,
  showDownloads: true,
  showComments: true,
  showAnnouncements: true,
  playerScrubPreview: true,
  playerScreenLock: true,
  playerAutoNext: true,
};

export const DEFAULT_SITE: SiteConfig = {
  siteName: "MovieFox",
  tagline: "Premium movies, shorts and timeless classics",
  logoUrl: "",
  faviconUrl: "",
  footerText: "© MovieFox. Watch licensed and public-domain films in HD.",
  accent: "emerald",
  background: "aurora",
  features: DEFAULT_FEATURES,
};

export type AccentPreset = {
  id: string;
  name: string;
  color: string;
  shades: { 300: string; 400: string; 500: string; 600: string };
};

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "emerald", name: "Emerald", color: "#00e07a", shades: { 300: "#7dffc4", 400: "#33f09c", 500: "#00e07a", 600: "#00b862" } },
  { id: "cyan", name: "Cyan", color: "#22d3ee", shades: { 300: "#a5f3fc", 400: "#67e8f9", 500: "#22d3ee", 600: "#0891b2" } },
  { id: "violet", name: "Violet", color: "#a78bfa", shades: { 300: "#ddd6fe", 400: "#c4b5fd", 500: "#a78bfa", 600: "#7c3aed" } },
  { id: "rose", name: "Rose", color: "#fb7185", shades: { 300: "#fecdd3", 400: "#fda4af", 500: "#fb7185", 600: "#e11d48" } },
  { id: "amber", name: "Amber", color: "#fbbf24", shades: { 300: "#fde68a", 400: "#fcd34d", 500: "#fbbf24", 600: "#d97706" } },
  { id: "blue", name: "Blue", color: "#60a5fa", shades: { 300: "#bfdbfe", 400: "#93c5fd", 500: "#60a5fa", 600: "#2563eb" } },
];

export const BACKGROUND_PRESETS: { id: BackgroundPreset; name: string }[] = [
  { id: "aurora", name: "Aurora" },
  { id: "ember", name: "Ember" },
  { id: "ocean", name: "Ocean" },
  { id: "grape", name: "Grape" },
  { id: "midnight", name: "Midnight" },
];

export function resolveAccent(id: string): AccentPreset {
  return ACCENT_PRESETS.find((a) => a.id === id) ?? ACCENT_PRESETS[0];
}

type StoredSite = Partial<Omit<SiteConfig, "features">> & { features?: Partial<FeatureFlags> };

export const getSiteConfig = cache(async (): Promise<SiteConfig> => {
  try {
    const admin = createAdminSupabase();
    const { data } = await admin.from("app_settings").select("value").eq("key", "site").maybeSingle();
    const v = (data?.value ?? {}) as StoredSite;
    const accent = ACCENT_PRESETS.some((a) => a.id === v.accent) ? (v.accent as string) : DEFAULT_SITE.accent;
    const background = BACKGROUND_PRESETS.some((b) => b.id === v.background)
      ? (v.background as BackgroundPreset)
      : DEFAULT_SITE.background;
    return {
      siteName: (v.siteName || DEFAULT_SITE.siteName).toString().slice(0, 60),
      tagline: (v.tagline || DEFAULT_SITE.tagline).toString().slice(0, 160),
      logoUrl: (v.logoUrl || "").toString(),
      faviconUrl: (v.faviconUrl || "").toString(),
      footerText: (v.footerText ?? DEFAULT_SITE.footerText).toString().slice(0, 240),
      accent,
      background,
      features: { ...DEFAULT_FEATURES, ...(v.features ?? {}) },
    };
  } catch {
    return DEFAULT_SITE;
  }
});

export async function getActiveAnnouncements(): Promise<Announcement[]> {
  try {
    const admin = createAdminSupabase();
    const { data, error } = await admin
      .from("announcements")
      .select("*")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error || !data) return [];
    const now = Date.now();
    return (data as Announcement[]).filter((a) => {
      if (a.starts_at && new Date(a.starts_at).getTime() > now) return false;
      if (a.ends_at && new Date(a.ends_at).getTime() < now) return false;
      return true;
    });
  } catch {
    return [];
  }
}
