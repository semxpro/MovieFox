import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getInternetArchiveCredentials } from "@/lib/storage";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const creds = await getInternetArchiveCredentials();
  if (!creds.accessKey || !creds.secretKey) {
    return NextResponse.json({ error: "Internet Archive keys are not configured. Add them in Storage settings." }, { status: 400 });
  }
  return NextResponse.json({
    accessKey: creds.accessKey,
    secretKey: creds.secretKey,
    collection: creds.collection,
  });
}

export async function POST(request: Request) {
  // Mark a storage provider as verified/connected (admin only, records last check).
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  try {
    const body = await request.json();
    const admin = createAdminSupabase();
    await admin
      .from("app_settings")
      .upsert({ key: "storage_last_check", value: { at: new Date().toISOString(), note: String(body.note || "") }, updated_at: new Date().toISOString() }, { onConflict: "key" });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
