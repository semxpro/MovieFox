import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { TMDB_DEFAULTS, analyzeTitle, getTmdbConfig, getTmdbDetails, searchTmdb } from "@/lib/tmdb";

const KEYS = ["TMDB_API_KEY", "TMDB_READ_ACCESS_TOKEN", "TMDB_BASE_URL", "TMDB_IMAGE_BASE_URL", "TMDB_LANGUAGE", "TMDB_DEFAULT_REGION"] as const;

function mask(v: string) {
  if (!v) return "";
  if (v.length <= 8) return "••••••••";
  return `${v.slice(0, 4)}••••••••${v.slice(-4)}`;
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  const cfg = await getTmdbConfig();
  return NextResponse.json({
    config: {
      source: cfg.source,
      api_key_set: Boolean(cfg.apiKey),
      read_token_set: Boolean(cfg.readToken),
      api_key_masked: mask(cfg.apiKey),
      read_token_masked: mask(cfg.readToken),
      base_url: cfg.baseUrl,
      image_base_url: cfg.imageBaseUrl,
      language: cfg.language,
      region: cfg.region,
      defaults: TMDB_DEFAULTS,
    },
  });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  try {
    const body = await request.json();
    const admin = createAdminSupabase();
    const { data: existing } = await admin.from("app_settings").select("value").eq("key", "tmdb").maybeSingle();
    const prev = (existing?.value ?? {}) as Record<string, string>;
    const next: Record<string, string> = { ...prev };
    for (const key of KEYS) {
      if (typeof body[key] === "string" && body[key].trim() !== "") next[key] = body[key].trim();
    }
    if (body.clear_api_key) delete next.TMDB_API_KEY;
    if (body.clear_read_token) delete next.TMDB_READ_ACCESS_TOKEN;
    for (const k of ["TMDB_BASE_URL", "TMDB_IMAGE_BASE_URL", "TMDB_LANGUAGE", "TMDB_DEFAULT_REGION"]) {
      if (next[k] === undefined) next[k] = TMDB_DEFAULTS[k === "TMDB_BASE_URL" ? "baseUrl" : k === "TMDB_IMAGE_BASE_URL" ? "imageBaseUrl" : k === "TMDB_LANGUAGE" ? "language" : "region"];
    }
    const { error } = await admin.from("app_settings").upsert({ key: "tmdb", value: next, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not save TMDB settings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  try {
    const body = await request.json();
    const action = String(body.action || "");
    const admin = createAdminSupabase();

    if (action === "search") {
      const results = await searchTmdb(String(body.query || ""), {
        mediaType: body.mediaType === "tv" ? "tv" : body.mediaType === "movie" ? "movie" : undefined,
        year: body.year ? String(body.year) : undefined,
      });
      return NextResponse.json({ results });
    }

    if (action === "details") {
      const mediaType = body.mediaType === "tv" ? "tv" : "movie";
      const id = Number(body.id);
      if (!id) return NextResponse.json({ error: "TMDB id is required." }, { status: 400 });
      const analysis = await getTmdbDetails(mediaType, id);
      return NextResponse.json({ analysis });
    }

    if (action === "analyze") {
      const query = String(body.query || "").trim();
      if (!query) return NextResponse.json({ error: "Title is required for TMDB analysis." }, { status: 400 });
      const mediaType = body.mediaType === "tv" || body.mediaType === "series" ? "tv" : "movie";
      const result = await analyzeTitle({ query, year: body.year ? String(body.year) : undefined, mediaType });
      if (!result) return NextResponse.json({ analysis: null, alternatives: [], message: "No TMDB match found." });

      let jobId: string | null = body.jobId ? String(body.jobId) : null;
      try {
        if (jobId) {
          await admin.from("upload_jobs").update({ status: "analyzed", analysis: result.analysis, query, error: null }).eq("id", jobId);
        } else {
          const { data: job } = await admin
            .from("upload_jobs")
            .insert({
              admin_id: auth.user.id,
              title: result.analysis.title,
              media_type: mediaType,
              query,
              file_key: body.fileKey ? String(body.fileKey) : null,
              status: "analyzed",
              analysis: result.analysis,
            })
            .select("id")
            .single();
          jobId = job?.id ?? null;
        }
      } catch {
        // job tracking is best-effort
      }
      return NextResponse.json({ analysis: result.analysis, alternatives: result.alternatives, jobId });
    }

    if (action === "test") {
      const results = await searchTmdb("Inception", { mediaType: "movie" });
      return NextResponse.json({ ok: results.length > 0, sample: results[0]?.title ?? "" });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "TMDB request failed." }, { status: 502 });
  }
}
