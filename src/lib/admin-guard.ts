import { createServerSupabase, isAdminEmail } from "@/lib/supabase/server";

export async function requireAdmin() {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !isAdminEmail(user.email)) {
      return { ok: false as const, user: null };
    }
    return { ok: true as const, user };
  } catch {
    return { ok: false as const, user: null };
  }
}
