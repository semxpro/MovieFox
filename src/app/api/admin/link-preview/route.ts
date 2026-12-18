import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";

function isPrivateHost(hostname: string) {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return true;
  if (h === "::1" || h === "[::1]") return true;
  if (/^(10|127)\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const raw = String(body.url || "").trim();
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      return NextResponse.json({ ok: false, error: "Enter a valid URL that starts with http:// or https://" }, { status: 400 });
    }
    if (!/^https?:$/.test(parsed.protocol)) {
      return NextResponse.json({ ok: false, error: "Only http and https links are allowed." }, { status: 400 });
    }
    if (isPrivateHost(parsed.hostname)) {
      return NextResponse.json({ ok: false, error: "Private and local network addresses are not allowed." }, { status: 400 });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      let res = await fetch(parsed.toString(), { method: "HEAD", redirect: "follow", signal: controller.signal, cache: "no-store" });
      if (res.status === 405 || res.status === 403) {
        res = await fetch(parsed.toString(), { method: "GET", headers: { Range: "bytes=0-0" }, redirect: "follow", signal: controller.signal, cache: "no-store" });
      }
      clearTimeout(timer);
      const contentType = (res.headers.get("content-type") || "").split(";")[0];
      const length = Number(res.headers.get("content-length") || 0);
      return NextResponse.json({
        ok: res.status < 400,
        status: res.status,
        url: parsed.toString(),
        contentType,
        size: length || null,
        reachable: res.status < 400,
        video: /^video\//i.test(contentType) || /\.(mp4|m4v|webm|mov|mkv|m3u8|mpd)(\?|$)/i.test(parsed.pathname),
        subtitle: /^text\//i.test(contentType) || /\.(vtt|srt)$/i.test(parsed.pathname),
        image: /^image\//i.test(contentType),
      });
    } catch (e) {
      clearTimeout(timer);
      return NextResponse.json({
        ok: false,
        reachable: false,
        error: e instanceof Error && e.name === "AbortError" ? "The link took too long to answer." : "Could not reach the link.",
      });
    }
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
}
