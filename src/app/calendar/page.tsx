import type { Metadata } from "next";
import { createServerSupabase, getSessionUser } from "@/lib/supabase/server";
import CalendarClient, { type ReleaseItem } from "@/components/CalendarClient";

export const metadata: Metadata = { title: "Release Calendar" };
export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const user = await getSessionUser();
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("release_events").select("id, media_type, title, synopsis, poster_url, release_date").order("release_date", { ascending: true }).limit(40);
  let reminders: string[] = [];
  if (user) {
    const { data: rem } = await supabase.from("reminders").select("event_id").eq("user_id", user.id);
    reminders = ((rem ?? []) as { event_id: string }[]).map((r) => r.event_id);
  }
  return <CalendarClient events={((data ?? []) as ReleaseItem[])} userId={user?.id ?? null} initialReminders={reminders} />;
}
