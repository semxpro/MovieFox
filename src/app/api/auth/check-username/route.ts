import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const username = (searchParams.get("username") || "").trim().toLowerCase();

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return NextResponse.json({ available: false, reason: "invalid" });
  }

  try {
    const admin = createAdminSupabase();
    const { data, error } = await admin
      .from("profiles")
      .select("id")
      .ilike("username", username)
      .limit(1);
    if (error) {
      console.error("check-username error", error.message);
      return NextResponse.json({ available: false, reason: "error" }, { status: 500 });
    }
    return NextResponse.json({ available: (data ?? []).length === 0 });
  } catch (e) {
    console.error("check-username failed", e);
    return NextResponse.json({ available: false, reason: "error" }, { status: 500 });
  }
}
