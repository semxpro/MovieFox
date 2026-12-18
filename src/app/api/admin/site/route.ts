import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { BACKGROUND_PRESETS, getSiteConfig, ACCENT_PRESETS } from "@/lib/site-config";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  return NextResponse.json({ site: await getSiteConfig(), accents: ACCENT_PRESETS, backgrounds: BACKGROUND_PRESETS });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const current = await getSiteConfig();
    const input = (body.site ?? {}) as Record<string, unknown>;
    const accent = ACCENT_PRESETS.some((a) => a.id === input.accent) ? String(input.accent) : current.accent;
    const background = BACKGROUND_PRESETS.some((b) => b.id === input.background) ? String(input.background) : current.background;

    const next = {
      siteName: input.siteName != null ? String(input.siteName).trim().slice(0, 60) || current.siteName : current.siteName,
      tagline: input.tagline != null ? String(input.tagline).trim().slice(0, 160) : current.tagline,
      logoUrl: input.logoUrl != null ? String(input.logoUrl).trim() : current.logoUrl,
      faviconUrl: input.faviconUrl != null ? String(input.faviconUrl).trim() : current.faviconUrl,
      footerText: input.footerText != null ? String(input.footerText).trim().slice(0, 240) : current.footerText,
      accent,
      background,
      features:
        input.features && typeof input.features === "object"
          ? { ...current.features, ...(input.features as Record<string, boolean>) }
          : current.features,
    };

    const admin = createAdminSupabase();
    const { error } = await admin
      .from("app_settings")
      .upsert({ key: "site", value: next, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, site: next });
  } catch (e) {
    console.error("site settings PUT", e);
    return NextResponse.json({ error: "Could not save site settings." }, { status: 500 });
  }
}
