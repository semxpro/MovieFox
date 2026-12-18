import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type HealthRow = {
  id: string;
  kind: "movie" | "episode";
  title: string;
  label: string;
  url: string;
  status: "ok" | "slow" | "dead";
  ms: number;
  http: number;
};

const SLOW_MS = 4500;

async function check(url: string): Promise<{ status: HealthRow["status"]; ms: number; http: number }> {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(url, { method: "HEAD", headers: { Range: "bytes=0-1", "User-Agent": "MovieFox-Health/1.0" }, signal: ctrl.signal, cache: "no-store" });
    const ms = Date.now() - started;
    if (!res.ok && res.status !== 206) return { status: "dead", ms, http: res.status };
    return { status: ms > SLOW_MS ? "slow" : "ok", ms, http: res.status };
  } catch {
    return { status: "dead", ms: Date.now() - started, http: 0 };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const admin = createAdminSupabase();
  const [{ data: sources }, { data: movies }, { data: episodes }] = await Promise.all([
    admin.from("movie_sources").select("id, movie_id, episode_id, label, language, url").limit(400),
    admin.from("movies").select("id, title"),
    admin.from("episodes").select("id, title"),
  ]);
  const movieTitle = new Map((movies ?? []).map((m) => [m.id as string, m.title as string]));
  const episodeTitle = new Map((episodes ?? []).map((e) => [e.id as string, e.title as string]));

  const rows = (sources ?? []) as { id: string; movie_id: string | null; episode_id: string | null; label: string; language: string; url: string }[];
  const results: HealthRow[] = [];
  const queue = [...rows];
  const workers = Array.from({ length: 6 }, async () => {
    for (;;) {
      const s = queue.shift();
      if (!s) return;
      const r = await check(s.url);
      results.push({
        id: s.id,
        kind: s.movie_id ? "movie" : "episode",
        title: (s.movie_id ? movieTitle.get(s.movie_id) : episodeTitle.get(s.episode_id ?? "")) || "Untitled",
        label: `${s.language || "Original"} · ${s.label || "Source"}`,
        url: s.url,
        ...r,
      });
    }
  });
  await Promise.all(workers);
  results.sort((a, b) => (a.status === b.status ? b.ms - a.ms : a.status === "dead" ? -1 : b.status === "dead" ? 1 : a.status === "slow" ? -1 : 1));

  return NextResponse.json({
    checked_at: new Date().toISOString(),
    total: results.length,
    dead: results.filter((r) => r.status === "dead").length,
    slow: results.filter((r) => r.status === "slow").length,
    ok: results.filter((r) => r.status === "ok").length,
    results,
  });
}
