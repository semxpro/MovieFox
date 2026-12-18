import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

/** Smart resume / cross-device sync: save movie or episode playback position for logged-in users. */
export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabase();
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) return NextResponse.json({ ok: false, guest: true });

    const body = await request.json();
    const progress = Math.max(0, Math.floor(Number(body.progress || 0)));
    const duration = Math.max(0, Math.floor(Number(body.duration || 0)));
    const completed = Boolean(body.completed) || (duration > 0 && progress >= duration - 15);
    const admin = createAdminSupabase();

    if (body.episodeId) {
      const { error } = await admin.from("episode_watch_history").upsert(
        {
          user_id: user.id,
          episode_id: String(body.episodeId),
          series_id: body.seriesId ? String(body.seriesId) : null,
          progress_seconds: progress,
          duration_seconds: duration,
          completed,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,episode_id" }
      );
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    if (body.movieId) {
      const { error } = await admin.from("watch_history").upsert(
        {
          user_id: user.id,
          movie_id: String(body.movieId),
          progress_seconds: progress,
          duration_seconds: duration,
          completed,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,movie_id" }
      );
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: "Provide movieId or episodeId." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Could not save progress." }, { status: 500 });
  }
}
