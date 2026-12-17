import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";

const ID_RE = /^[A-Za-z0-9._-]{1,120}$/;

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const identifier = (searchParams.get("identifier") || "").trim();
  if (!ID_RE.test(identifier)) {
    return NextResponse.json({ error: "Enter a valid Internet Archive identifier." }, { status: 400 });
  }

  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
      cache: "no-store",
    });
    if (!res.ok) return NextResponse.json({ error: "Internet Archive item not found." }, { status: 404 });

    const json = await res.json();
    const md = json.metadata ?? {};
    const files = (json.files ?? []) as Array<{ name: string; format?: string; size?: string; title?: string }>;

    const videos = files
      .filter((f) => /\.(mp4|m4v|webm|ogv)$/i.test(f.name))
      .map((f) => ({
        name: f.name,
        format: f.format || "",
        size: Number(f.size || 0),
        url: `https://archive.org/download/${identifier}/${encodeURIComponent(f.name)}`,
      }))
      .sort((a, b) => b.size - a.size)
      .slice(0, 12);

    const subtitles = files
      .filter((f) => /\.(vtt|srt)$/i.test(f.name))
      .map((f) => f.name)
      .slice(0, 8);

    return NextResponse.json({
      identifier,
      title: typeof md.title === "string" ? md.title : identifier,
      description: typeof md.description === "string" ? md.description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 900) : "",
      year: md.year ? String(md.year).slice(0, 4) : md.date ? String(md.date).slice(0, 4) : "",
      creator: md.creator || md.director || "",
      subject: md.subject || "",
      poster: `https://archive.org/services/img/${identifier}`,
      videos,
      subtitles,
    });
  } catch (e) {
    console.error("archive metadata failed", e);
    return NextResponse.json({ error: "Could not reach Internet Archive." }, { status: 502 });
  }
}
