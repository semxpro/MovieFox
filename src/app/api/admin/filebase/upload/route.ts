import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import {
  abortMultipartUpload,
  completeMultipartUpload,
  createMultipartUpload,
  gatewayUrlFor,
  getFilebaseConfig,
  listUploadParts,
  presignUploadPart,
  safeFileName,
  sanitizeFolder,
  sanitizeKey,
} from "@/lib/filebase";

function partSizeFor(size: number) {
  if (size > 1.5 * 1024 * 1024 * 1024) return 32 * 1024 * 1024;
  if (size > 200 * 1024 * 1024) return 16 * 1024 * 1024;
  return 8 * 1024 * 1024;
}

function validKey(key: string) {
  return Boolean(key) && sanitizeKey(key) === key && key.includes("/");
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  try {
    const body = await request.json();
    const action = String(body.action || "");
    const cfg = await getFilebaseConfig();
    if (!cfg.accessKey || !cfg.secretKey) {
      return NextResponse.json({ error: "Filebase keys are not configured. Add them in Admin -> Storage." }, { status: 400 });
    }

    if (action === "create") {
      const folder = sanitizeFolder(String(body.folder || "uploads"));
      const name = safeFileName(String(body.name || "file"));
      const size = Number(body.size || 0);
      const contentType = String(body.contentType || "application/octet-stream");
      const key = sanitizeKey(`${folder}/${Date.now().toString(36)}-${name}`);
      const uploadId = await createMultipartUpload(cfg, key, contentType);
      return NextResponse.json({ ok: true, key, uploadId, partSize: partSizeFor(size), bucket: cfg.bucket });
    }

    if (action === "part") {
      const key = String(body.key || "");
      const uploadId = String(body.uploadId || "");
      const partNumber = Number(body.partNumber || 0);
      if (!validKey(key) || !uploadId || partNumber < 1 || partNumber > 10000) {
        return NextResponse.json({ error: "Invalid upload part request." }, { status: 400 });
      }
      return NextResponse.json({ ok: true, url: presignUploadPart(cfg, key, uploadId, partNumber) });
    }

    if (action === "parts") {
      const key = String(body.key || "");
      const uploadId = String(body.uploadId || "");
      if (!validKey(key) || !uploadId) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
      const parts = await listUploadParts(cfg, key, uploadId);
      return NextResponse.json({ ok: true, parts });
    }

    if (action === "complete") {
      const key = String(body.key || "");
      const uploadId = String(body.uploadId || "");
      const parts = Array.isArray(body.parts)
        ? (body.parts as { partNumber: number; etag: string }[]).filter((p) => p && p.partNumber && p.etag)
        : [];
      if (!validKey(key) || !uploadId || !parts.length) {
        return NextResponse.json({ error: "Invalid complete request." }, { status: 400 });
      }
      const done = await completeMultipartUpload(cfg, key, uploadId, parts);
      return NextResponse.json({
        ok: true,
        key,
        cid: done.cid,
        etag: done.etag,
        url: gatewayUrlFor(cfg, done.cid),
      });
    }

    if (action === "abort") {
      const key = String(body.key || "");
      const uploadId = String(body.uploadId || "");
      if (validKey(key) && uploadId) await abortMultipartUpload(cfg, key, uploadId);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown upload action." }, { status: 400 });
  } catch (e) {
    console.error("filebase upload action failed", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload request failed." }, { status: 500 });
  }
}
