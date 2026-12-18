import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";

type Integration = {
  id: string;
  name: string;
  type: string;
  base_url: string;
  api_key: string;
  api_secret: string;
  webhook_url: string;
  enabled: boolean;
};

const KEY = "integrations";

async function readAll(): Promise<Integration[]> {
  try {
    const admin = createAdminSupabase();
    const { data } = await admin.from("app_settings").select("value").eq("key", KEY).maybeSingle();
    const v = data?.value as { items?: Integration[] } | null;
    return Array.isArray(v?.items) ? (v!.items as Integration[]) : [];
  } catch {
    return [];
  }
}

function mask(value: string) {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}••••••••${value.slice(-4)}`;
}

function publicView(items: Integration[]) {
  return items.map((p) => ({
    id: p.id,
    name: p.name,
    type: p.type,
    base_url: p.base_url,
    webhook_url: p.webhook_url,
    enabled: p.enabled !== false,
    api_key_set: Boolean(p.api_key),
    api_secret_set: Boolean(p.api_secret),
    api_key_masked: mask(p.api_key || ""),
  }));
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  return NextResponse.json({ integrations: publicView(await readAll()) });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const current = await readAll();
    const incoming = Array.isArray(body.integrations) ? body.integrations : [];
    const next: Integration[] = incoming.map((p: Partial<Integration>, i: number) => {
      const old = current.find((c) => c.id === p.id);
      return {
        id: p.id ? String(p.id) : `int_${Date.now()}_${i}`,
        name: String(p.name || "Integration").slice(0, 80),
        type: String(p.type || "api").slice(0, 40),
        base_url: String(p.base_url || "").slice(0, 400),
        api_key: p.api_key ? String(p.api_key) : old?.api_key || "",
        api_secret: p.api_secret ? String(p.api_secret) : old?.api_secret || "",
        webhook_url: String(p.webhook_url || "").slice(0, 400),
        enabled: p.enabled !== false,
      };
    });

    const admin = createAdminSupabase();
    const { error } = await admin
      .from("app_settings")
      .upsert({ key: KEY, value: { items: next }, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, integrations: publicView(next) });
  } catch (e) {
    console.error("integrations PUT", e);
    return NextResponse.json({ error: "Could not save integrations." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const id = String(body.id || "");
    const items = await readAll();
    const item = items.find((p) => p.id === id);
    if (!item) return NextResponse.json({ ok: false, message: "Integration not found." }, { status: 404 });

    // Test the saved values, optionally overridden by unsaved form values.
    const baseUrl = body.base_url ? String(body.base_url) : item.base_url;
    const apiKey = body.api_key ? String(body.api_key) : item.api_key;
    const webhookUrl = body.webhook_url ? String(body.webhook_url) : item.webhook_url;
    const target = (baseUrl || webhookUrl || "").trim();
    if (!/^https?:\/\//i.test(target)) {
      return NextResponse.json({ ok: false, message: "Add a valid http(s) base URL or webhook URL first." }, { status: 400 });
    }
    if (!apiKey && body.api_secret === undefined && item.type !== "webhook") {
      // still allow testing public endpoints
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const method = item.type === "webhook" ? "POST" : "GET";
      const res = await fetch(target, {
        method,
        headers: {
          ...(apiKey ? { Authorization: `Bearer ${apiKey}`, "X-API-Key": apiKey } : {}),
          ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
        },
        body: method === "POST" ? JSON.stringify({ event: "test", source: "moviefox" }) : undefined,
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      const ok = res.status < 400;
      return NextResponse.json({
        ok,
        message: ok ? `Connection OK (status ${res.status}).` : `Endpoint replied with status ${res.status}.`,
        status: res.status,
      });
    } catch (e) {
      clearTimeout(timer);
      return NextResponse.json({
        ok: false,
        message: e instanceof Error && e.name === "AbortError" ? "Connection timed out after 10 seconds." : "Could not reach the endpoint.",
      });
    }
  } catch (e) {
    console.error("integrations test", e);
    return NextResponse.json({ ok: false, message: "Test failed." }, { status: 500 });
  }
}
