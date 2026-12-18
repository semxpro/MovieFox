import type { Metadata } from "next";
import { createServerSupabase, getSessionUser, isAdminEmail } from "@/lib/supabase/server";
import MeClient from "@/components/MeClient";

export const metadata: Metadata = { title: "Me" };
export const dynamic = "force-dynamic";

export default async function MePage() {
  const user = await getSessionUser();

  if (!user) {
    return <MeClient user={null} history={[]} listCount={0} commentCount={0} claimedToday={false} />;
  }

  const supabase = await createServerSupabase();
  const today = new Date().toISOString().slice(0, 10);

  const [profileRes, historyRes, listRes, commentsRes, claimRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("watch_history")
      .select("progress_seconds, duration_seconds, updated_at, movies(slug, title, poster_url, year, type, rating, genres, created_at, languages, description, backdrop_url, runtime_minutes, country, trailer_url, featured, trending, published, download_enabled, id)")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(10),
    supabase.from("watchlist").select("movie_id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("comments").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("reward_claims").select("id").eq("user_id", user.id).eq("reward_date", today).maybeSingle(),
  ]);

  const profile = profileRes.data;
  const displayName = profile?.display_name || user.user_metadata?.display_name || user.email?.split("@")[0] || "MovieFox user";

  const history = (historyRes.data ?? [])
    .filter((h) => h.movies)
    .map((h) => {
      const m = h.movies as unknown as {
        slug: string;
        title: string;
        poster_url: string | null;
        year: number | null;
        type: string;
      };
      return {
        slug: m.slug,
        title: m.title,
        poster_url: m.poster_url,
        year: m.year,
        type: m.type,
        progress: Number(h.progress_seconds ?? 0),
        duration: Number(h.duration_seconds ?? 0),
      };
    });

  return (
    <MeClient
      user={{
        id: user.id,
        email: user.email ?? "",
        username: profile?.username || user.user_metadata?.username || "user",
        displayName,
        points: Number(profile?.reward_points ?? 0),
        isAdmin: isAdminEmail(user.email) || Boolean(profile?.is_admin),
        avatarUrl: profile?.avatar_url || "",
        avatarLogo: profile?.avatar_logo || "fox",
      }}
      history={history}
      listCount={listRes.count ?? 0}
      commentCount={commentsRes.count ?? 0}
      claimedToday={Boolean(claimRes.data)}
    />
  );
}
