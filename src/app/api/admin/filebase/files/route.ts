import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import {
  deleteObject,
  deletePrefix,
  getFilebaseConfig,
  listObjects,
  sanitizeKey,
  withGatewayLinks,
} from "@/lib/filebase";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const cfg = await getFilebaseConfig();
  if (!cfg.accessKey || !cfg.secretKey) {
    return NextResponse.json({ error: "Filebase keys are not configured. Add them in Admin -> Storage." }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const raw = (searchParams.get("prefix") || "").replace(/^\/+/, "");
  const prefix = raw ? (raw.endsWith("/") ? raw : `${raw}/`) : "";

  try {
    const listed = await listObjects(cfg, { prefix, delimiter: "/", maxKeys: 200 });
    const files = await withGatewayLinks(cfg, listed.files);
    return NextResponse.json({
      ok: true,
      prefix,
      folders: listed.folders,
      files,
      truncated: listed.truncated,
      bucket: cfg.bucket,
      gatewayUrl: cfg.gatewayUrl,
    });
  } catch (e) {
    console.error("filebase list failed", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not list files." }, { status: 502 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const cfg = await getFilebaseConfig();
  if (!cfg.accessKey || !cfg.secretKey) {
    return NextResponse.json({ error: "Filebase keys are not configured." }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key");
  const prefix = searchParams.get("prefix");

  try {
    if (key) {
      const safe = sanitizeKey(key);
      if (safe !== key) return NextResponse.json({ error: "Invalid file key." }, { status: 400 });
      await deleteObject(cfg, safe);
      return NextResponse.json({ ok: true, deleted: 1 });
    }
    if (prefix) {
      const clean = prefix.replace(/^\/+/, "").replace(/\/+$/, "");
      if (!clean || !/^[\w.\-]+(\/[\w.\-]+)*$/.test(clean)) {
        return NextResponse.json({ error: "Invalid folder." }, { status: 400 });
      }
      const removed = await deletePrefix(cfg, `${clean}/`);
      return NextResponse.json({ ok: true, deleted: removed });
    }
    return NextResponse.json({ error: "Provide a key or prefix." }, { status: 400 });
  } catch (e) {
    console.error("filebase delete failed", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not delete." }, { status: 502 });
  }
}
