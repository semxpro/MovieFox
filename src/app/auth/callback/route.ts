import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const nextParam = url.searchParams.get("next") || "/";
  const next = nextParam.startsWith("/") ? nextParam : "/";

  if (url.searchParams.get("error")) {
    return NextResponse.redirect(new URL("/login?error=1", url.origin));
  }

  try {
    const supabase = await createServerSupabase();
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return NextResponse.redirect(new URL("/login?error=1", url.origin));
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as "signup" | "recovery" | "email" | "magiclink" | "invite" | "email_change",
      });
      if (error) return NextResponse.redirect(new URL("/login?error=1", url.origin));
    }
  } catch {
    return NextResponse.redirect(new URL("/login?error=1", url.origin));
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
