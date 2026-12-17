import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase, getSessionUser } from "@/lib/supabase/server";
import SettingsForm from "@/components/SettingsForm";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/me/settings");

  const supabase = await createServerSupabase();
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-36 pt-5 sm:px-6">
      <div className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Account</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Settings</h1>
      </div>
      <SettingsForm
        userId={user.id}
        email={user.email ?? ""}
        initialDisplayName={profile?.display_name || user.user_metadata?.display_name || ""}
        initialUsername={profile?.username || user.user_metadata?.username || ""}
      />
    </div>
  );
}
