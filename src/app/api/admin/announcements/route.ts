import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";

function payload(a: Record<string, unknown>) {
  return {
    title: (a.title || "").toString().trim().slice(0, 120),
    body: (a.body || "").toString().trim().slice(0, 2000),
    kind: a.kind === "modal" ? "modal" : "banner",
    cta_label: a.cta_label ? String(a.cta_label).trim().slice(0, 60) : null,
    cta_url: a.cta_url ? String(a.cta_url).trim().slice(0, 400) : null,
    active: Boolean(a.active),
    starts_at: a.starts_at ? new Date(String(a.starts_at)).toISOString() : null,
    ends_at: a.ends_at ? new Date(String(a.ends_at)).toISOString() : null,
  };
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  const admin = createAdminSupabase();
  const { data, error } = await admin.from("announcements").select("*").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ announcements: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  try {
    const body = await request.json();
    const p = payload(body.announcement ?? {});
    if (!p.title) return NextResponse.json({ error: "Title is required." }, { status: 400 });
    const admin = createAdminSupabase();
    const { data, error } = await admin.from("announcements").insert(p).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ announcement: data });
  } catch {
    return NextResponse.json({ error: "Could not save the announcement." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  try {
    const body = await request.json();
    const id = body.announcement?.id;
    if (!id) return NextResponse.json({ error: "Announcement id is required." }, { status: 400 });
    const p = payload(body.announcement);
    if (!p.title) return NextResponse.json({ error: "Title is required." }, { status: 400 });
    const admin = createAdminSupabase();
    const { data, error } = await admin.from("announcements").update(p).eq("id", id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ announcement: data });
  } catch {
    return NextResponse.json({ error: "Could not update the announcement." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Announcement id is required." }, { status: 400 });
  const admin = createAdminSupabase();
  const { error } = await admin.from("announcements").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
