"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Image as ImageIcon, Loader2, Monitor, Palette, Save } from "lucide-react";
import { ImageField } from "@/components/admin/MediaFields";
import { Badge, Toast, Toggle, useToast } from "@/components/admin/ui";
import { areaCls, btnPrimary, cardCls, inputCls, labelCls } from "@/components/admin/shared";
import type { BackgroundPreset, FeatureFlags, SiteConfig } from "@/lib/types";

type Accent = { id: string; name: string; color: string };

const FEATURE_LABELS: { key: keyof FeatureFlags; label: string; hint: string }[] = [
  { key: "showHero", label: "Hero slider on home", hint: "Show the large featured slider at the top of the home page." },
  { key: "showPromoBanners", label: "Promo banners", hint: "Show the premium and daily reward banners on the home page." },
  { key: "showBrowse", label: "Browse link", hint: "Show Browse in the header and bottom navigation." },
  { key: "showShorts", label: "Shorts link", hint: "Show Shorts in the header and bottom navigation." },
  { key: "showSeries", label: "Series section", hint: "Show series links and pages." },
  { key: "showDownloads", label: "Download button", hint: "Allow viewers to download the active source when the title allows it." },
  { key: "showComments", label: "Comments", hint: "Show the comment section under movie pages." },
  { key: "showAnnouncements", label: "Announcements", hint: "Show active banners and modals across the site." },
  { key: "playerScrubPreview", label: "Player scrub preview", hint: "Show frame thumbnails while hovering or dragging the timeline." },
  { key: "playerScreenLock", label: "Player screen lock", hint: "Show the screen lock button in the player controls." },
  { key: "playerAutoNext", label: "Next episode autoplay", hint: "Offer the next episode button and autoplay for series." },
];

export default function SitePanel() {
  const router = useRouter();
  const [site, setSite] = useState<SiteConfig | null>(null);
  const [accents, setAccents] = useState<Accent[]>([]);
  const [backgrounds, setBackgrounds] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/site", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setSite(json.site);
      setAccents(json.accents ?? []);
      setBackgrounds(json.backgrounds ?? []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!site) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/site", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ site }),
      });
      const json = await res.json();
      if (!res.ok) show(json.error || "Could not save site settings.", false);
      else {
        show("Site settings saved.");
        router.refresh();
      }
    } catch {
      show("Network error while saving.", false);
    }
    setBusy(false);
  }

  if (!site) {
    return (
      <div className="space-y-4 pb-24">
        <div className="skeleton h-10 w-64 rounded-xl" />
        <div className="skeleton h-64 rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-28">
      <Toast toast={toast} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Site</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Branding &amp; theme</h1>
          <p className="mt-1 text-sm text-white/45">Change the name, logo, favicon, footer, accent colour, background and site features.</p>
        </div>
        <button type="button" onClick={save} disabled={busy} className={btnPrimary}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save site settings
        </button>
      </div>

      <section className={`${cardCls} space-y-4 p-5`}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <ImageIcon className="h-5 w-5 text-fox-400" /> Branding
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Website name</label>
            <input value={site.siteName} onChange={(e) => setSite({ ...site, siteName: e.target.value })} className={inputCls} placeholder="MovieFox" />
          </div>
          <div>
            <label className={labelCls}>Tagline</label>
            <input value={site.tagline} onChange={(e) => setSite({ ...site, tagline: e.target.value })} className={inputCls} placeholder="Premium movies and series" />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Footer text</label>
            <textarea value={site.footerText} onChange={(e) => setSite({ ...site, footerText: e.target.value })} rows={2} className={areaCls} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <ImageField label="Logo" value={site.logoUrl} onChange={(logoUrl) => setSite({ ...site, logoUrl })} folder="branding/logo" rowKey="brand-logo" targetLabel="Branding · logo" target="branding" />
          <ImageField label="Favicon" value={site.faviconUrl} onChange={(faviconUrl) => setSite({ ...site, faviconUrl })} folder="branding/favicon" rowKey="brand-favicon" targetLabel="Branding · favicon" target="branding" />
        </div>
        <p className="text-xs text-white/35">Upload an image or paste a link. Leave the logo empty to use the built-in fox mark.</p>
      </section>

      <section className={`${cardCls} space-y-4 p-5`}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <Palette className="h-5 w-5 text-fox-400" /> Theme
        </h2>
        <div>
          <label className={labelCls}>Accent colour</label>
          <div className="flex flex-wrap gap-2">
            {accents.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setSite({ ...site, accent: a.id })}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                  site.accent === a.id ? "border-white/40 bg-white/10 text-white" : "border-white/10 bg-white/[0.04] text-white/60 hover:text-white"
                }`}
              >
                <span className="h-4 w-4 rounded-full" style={{ background: a.color }} />
                {a.name}
                {site.accent === a.id ? <Check className="h-3.5 w-3.5" /> : null}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={labelCls}>Background</label>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {backgrounds.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSite({ ...site, background: b.id as BackgroundPreset })}
                className={`relative overflow-hidden rounded-2xl border p-3 text-left text-xs font-bold transition ${
                  site.background === b.id ? "border-fox-500/60 text-white" : "border-white/10 text-white/60 hover:text-white"
                }`}
              >
                <span className={`site-bg-preview bg-${b.id} block h-14 rounded-xl`} />
                <span className="mt-2 flex items-center justify-between">
                  {b.name}
                  {site.background === b.id ? <Badge tone="success">Active</Badge> : null}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className={`${cardCls} space-y-3 p-5`}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <Monitor className="h-5 w-5 text-fox-400" /> Feature flags
        </h2>
        <p className="text-xs text-white/40">Turn site sections and player features on or off without a redeploy.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {FEATURE_LABELS.map((f) => (
            <Toggle
              key={f.key}
              label={f.label}
              hint={f.hint}
              checked={Boolean(site.features[f.key])}
              onChange={(v) => setSite({ ...site, features: { ...site.features, [f.key]: v } })}
            />
          ))}
        </div>
      </section>

      <div className="flex justify-end">
        <button type="button" onClick={save} disabled={busy} className={btnPrimary}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save site settings
        </button>
      </div>
    </div>
  );
}
