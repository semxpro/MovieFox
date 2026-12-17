import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";

type ExtraProvider = {
  id: string;
  name: string;
  type: string;
  base_url: string;
  api_key: string;
  api_secret: string;
};

type StorageSettings = {
  ia_access_key?: string;
  ia_secret_key?: string;
  ia_collection?: string;
  extra_providers?: ExtraProvider[];
};

async function readStorage(): Promise<StorageSettings> {
  const admin = createAdminSupabase();
  const { data } = await admin.from("app_settings").select("value").eq("key", "storage").maybeSingle();
  return ((data?.value ?? {}) as StorageSettings) || {};
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const storage = await readStorage();
  const envAccess = process.env.IA_ACCESS_KEY || "";
  const envSecret = process.env.IA_SECRET_KEY || "";

  return NextResponse.json({
    ia_access_key_set: Boolean(storage.ia_access_key || envAccess),
    ia_secret_key_set: Boolean(storage.ia_secret_key || envSecret),
    ia_source: storage.ia_access_key || storage.ia_secret_key ? "panel" : envAccess || envSecret ? "env" : "none",
    ia_collection: storage.ia_collection || process.env.IA_COLLECTION || "opensource_movies",
    extra_providers: (storage.extra_providers ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      type: p.type,
      base_url: p.base_url,
      api_key_set: Boolean(p.api_key),
      api_secret_set: Boolean(p.api_secret),
    })),
  });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const current = await readStorage();

    const next: StorageSettings = {
      ia_access_key: body.ia_access_key ? String(body.ia_access_key).trim() : current.ia_access_key,
      ia_secret_key: body.ia_secret_key ? String(body.ia_secret_key).trim() : current.ia_secret_key,
      ia_collection: body.ia_collection ? String(body.ia_collection).trim() : current.ia_collection || "opensource_movies",
      extra_providers: Array.isArray(body.extra_providers)
        ? body.extra_providers.map((p: Partial<ExtraProvider>, i: number) => ({
            id: p.id ? String(p.id) : `prov_${Date.now()}_${i}`,
            name: String(p.name || "Storage"),
            type: String(p.type || "s3"),
            base_url: String(p.base_url || ""),
            api_key: p.api_key ? String(p.api_key) : current.extra_providers?.find((c) => c.id === p.id)?.api_key || "",
            api_secret: p.api_secret
              ? String(p.api_secret)
              : current.extra_providers?.find((c) => c.id === p.id)?.api_secret || "",
          }))
        : current.extra_providers ?? [],
    };

    const admin = createAdminSupabase();
    const { error } = await admin
      .from("app_settings")
      .upsert({ key: "storage", value: next, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("admin settings PUT", e);
    return NextResponse.json({ error: "Could not save settings." }, { status: 500 });
  }
}
