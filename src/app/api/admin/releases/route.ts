import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  try {
    const body = await request.json();
    const title = String(body.title || "").trim();
    const release_date = String(body.release_date || "").trim();
    if (!title || !release_date) return NextResponse.json({ error: "Title and release date are required." }, { status: 400 });
    const when = new Date(release_date);
    if (Number.isNaN(when.getTime())) return NextResponse.json({ error: "Invalid release date." }, { status: 400 });
    const admin = createAdminSupabase();
    const { data, error } = await admin
      .from("release_events")
      .insert({
        title,
        release_date: when.toISOString(),
        media_type: ["movie", "series", "episode"].includes(String(body.media_type)) ? String(body.media_type) : "movie",
        poster_url: body.poster_url ? String(body.poster_url).trim() : null,
        synopsis: body.synopsis ? String(body.synopsis).trim() : null,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ release: data });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not add the release." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required." }, { status: 400 });
  const admin = createAdminSupabase();
  const { error } = await admin.from("release_events").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
