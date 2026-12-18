import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getFilebaseConfig, getStoredFilebaseConfig, type StoredFilebaseConfig } from "@/lib/filebase";

function mask(value: string) {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}••••••••${value.slice(-4)}`;
}

async function status() {
  const stored = await getStoredFilebaseConfig();
  const cfg = await getFilebaseConfig();
  const panelAccess = Boolean(stored.access_key);
  const panelSecret = Boolean(stored.secret_key);
  let source: "panel" | "env" | "none" = "none";
  if (panelAccess && panelSecret) source = "panel";
  else if (cfg.accessKey && cfg.secretKey) source = "env";
  return {
    source,
    access_key_set: Boolean(cfg.accessKey),
    secret_key_set: Boolean(cfg.secretKey),
    access_key_masked: mask(cfg.accessKey),
    secret_key_masked: cfg.secretKey ? "••••••••••••••••" : "",
    bucket: cfg.bucket,
    endpoint: cfg.endpoint,
    gateway_url: cfg.gatewayUrl,
    region: cfg.region,
    defaults: {
      bucket: "movie-fox",
      endpoint: "https://s3.filebase.io",
      gateway_url: "https://bright-teal-earwig.myfilebase.com",
      region: "auto",
    },
  };
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  return NextResponse.json(await status());
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = (await request.json()) as StoredFilebaseConfig & { clear?: boolean };
    const admin = createAdminSupabase();
    if (body.clear) {
      await admin.from("app_settings").delete().eq("key", "filebase");
      return NextResponse.json({ ok: true, ...(await status()) });
    }

    const current = await getStoredFilebaseConfig();
    const next: StoredFilebaseConfig = {
      access_key: body.access_key ? String(body.access_key).trim() : current.access_key,
      secret_key: body.secret_key ? String(body.secret_key).trim() : current.secret_key,
      bucket: body.bucket ? String(body.bucket).trim() : current.bucket,
      endpoint: body.endpoint ? String(body.endpoint).trim() : current.endpoint,
      gateway_url: body.gateway_url ? String(body.gateway_url).trim() : current.gateway_url,
      region: body.region ? String(body.region).trim() : current.region,
    };
    const { error } = await admin
      .from("app_settings")
      .upsert({ key: "filebase", value: next, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, ...(await status()) });
  } catch (e) {
    console.error("filebase settings PUT", e);
    return NextResponse.json({ error: "Could not save Filebase settings." }, { status: 500 });
  }
}
