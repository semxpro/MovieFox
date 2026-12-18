import { NextResponse } from "next/server";
import { verifyStream } from "@/lib/stream-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Tokenized, short-lived stream proxy.
 * The browser only sees /api/stream/<token>; upstream Filebase / gateway URLs stay on the server.
 * Anti-download: Content-Disposition inline, no-store, strict video/mp4 content type, no cache validators.
 */
async function handle(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const payload = verifyStream(decodeURIComponent(token));
  if (!payload) return NextResponse.json({ error: "Stream link expired or invalid. Reload the page." }, { status: 403 });

  let upstream: URL;
  try {
    upstream = new URL(payload.u);
  } catch {
    return NextResponse.json({ error: "Bad stream source." }, { status: 400 });
  }
  if (!/^https?:$/.test(upstream.protocol)) return NextResponse.json({ error: "Bad stream source." }, { status: 400 });

  const headers: Record<string, string> = { "User-Agent": "MovieFox-Stream/1.0" };
  const range = request.headers.get("range");
  if (range) headers.Range = range;

  let res: Response;
  try {
    res = await fetch(upstream.toString(), { method: request.method === "HEAD" ? "HEAD" : "GET", headers, redirect: "follow", cache: "no-store" });
  } catch {
    return NextResponse.json({ error: "Stream is not reachable right now." }, { status: 502 });
  }
  if (!res.ok && res.status !== 206) {
    return NextResponse.json({ error: `Upstream returned ${res.status}.` }, { status: 502 });
  }

  const out = new Headers();
  const isSub = payload.k === "s";
  out.set("Content-Type", isSub ? "text/vtt; charset=utf-8" : "video/mp4");
  out.set("Accept-Ranges", "bytes");
  out.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  out.set("Pragma", "no-cache");
  out.set("X-Content-Type-Options", "nosniff");
  out.set("Content-Disposition", "inline");
  const len = res.headers.get("content-length");
  if (len) out.set("Content-Length", len);
  const cr = res.headers.get("content-range");
  if (cr) out.set("Content-Range", cr);

  if (request.method === "HEAD" || !res.body) {
    return new NextResponse(null, { status: res.status === 206 ? 206 : 200, headers: out });
  }
  return new NextResponse(res.body, { status: res.status === 206 ? 206 : 200, headers: out });
}

export const GET = handle;
export const HEAD = handle;
