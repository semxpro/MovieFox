import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

/** Log a search for the personalized auto-suggestion engine (weighted DB + local signals). */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const query = String(body.query || "").trim().toLowerCase().slice(0, 80);
    if (!query || query.length < 2) return NextResponse.json({ ok: true });
    let userId: string | null = null;
    try {
      const supabase = await createServerSupabase();
      const { data } = await supabase.auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }
    const admin = createAdminSupabase();
    await admin.from("search_events").insert({ user_id: userId, query, media_type: body.mediaType === "series" ? "series" : "movie" });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
