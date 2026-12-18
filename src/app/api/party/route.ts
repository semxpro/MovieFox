import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { makeStreamUrl } from "@/lib/stream-token";

export const dynamic = "force-dynamic";

function makeCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

async function currentUser() {
  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}

/** GET /api/party?code=XXXXXX — room state + tokenized stream URL for the party movie. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = (searchParams.get("code") || "").trim().toUpperCase();
  if (!code) return NextResponse.json({ error: "Room code is required." }, { status: 400 });

  const admin = createAdminSupabase();
  const { data: room } = await admin.from("watch_parties").select("*").eq("code", code).maybeSingle();
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });

  const user = await currentUser();
  const [{ data: movie }, { data: sources }] = await Promise.all([
    admin.from("movies").select("id, slug, title, poster_url, backdrop_url, year, rating, runtime_minutes").eq("id", room.movie_id).maybeSingle(),
    admin.from("movie_sources").select("*").eq("movie_id", room.movie_id).order("is_default", { ascending: false }).order("sort", { ascending: true }),
  ]);
  const source = ((sources ?? []) as { id: string; url: string; label: string; language: string }[])[0];
  const streamUrl = source?.url ? makeStreamUrl(source.url, { sub: user?.id || "guest", guest: !user }) : "";
  const valid = streamUrl ? `/api/stream/${streamUrl.split("/api/stream/")[1]}` : "";

  return NextResponse.json({
    room: { code: room.code, position_seconds: Number(room.position_seconds || 0), playing: Boolean(room.playing), updated_at: room.updated_at, is_host: Boolean(user && user.id === room.host_id) },
    movie: movie ?? null,
    stream_url: valid,
    signed_in: Boolean(user),
  });
}

/** POST: create room, join, or sync playback state. */
export async function POST(request: Request) {
  try {
    const user = await currentUser();
    const body = await request.json();
    const action = String(body.action || "");
    const admin = createAdminSupabase();

    if (action === "create") {
      const movieId = String(body.movieId || "");
      const slug = String(body.slug || "");
      if (!movieId) return NextResponse.json({ error: "movieId is required." }, { status: 400 });
      const { data: movie } = await admin.from("movies").select("id").eq("id", movieId).maybeSingle();
      if (!movie) return NextResponse.json({ error: "Movie not found." }, { status: 400 });
      let code = makeCode();
      for (let i = 0; i < 5; i++) {
        const { data: exists } = await admin.from("watch_parties").select("code").eq("code", code).maybeSingle();
        if (!exists) break;
        code = makeCode();
      }
      const { error } = await admin.from("watch_parties").insert({
        code,
        movie_id: movieId,
        host_id: user?.id ?? null,
        position_seconds: Number(body.position || 0),
        playing: Boolean(body.playing),
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, code, slug, url: `/party/${code}` });
    }

    if (action === "sync") {
      const code = String(body.code || "").toUpperCase();
      const { data: room } = await admin.from("watch_parties").select("code, host_id").eq("code", code).maybeSingle();
      if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
      if (room.host_id && user?.id !== room.host_id) return NextResponse.json({ error: "Only the host can control playback." }, { status: 403 });
      await admin
        .from("watch_parties")
        .update({ position_seconds: Number(body.position || 0), playing: Boolean(body.playing), updated_at: new Date().toISOString() })
        .eq("code", code);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Watch party request failed." }, { status: 500 });
  }
}
