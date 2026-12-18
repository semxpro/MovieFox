import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminSupabase } from "@/lib/supabase/admin";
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
      const target = String(body.target || "file");
      const rawType = String(body.contentType || "application/octet-stream");
      const isVideoTarget = ["movie", "dub", "episode"].includes(target);
      const isVideo = isVideoTarget || rawType.toLowerCase().startsWith("video/") || /\.(mp4|mkv|m4v|mov|webm|avi)$/i.test(name);
      // Strict rule: every video file in the bucket is stored and served as video/mp4.
      const contentType = isVideo ? "video/mp4" : rawType;
      let finalName = name;
      if (isVideo && !/\.mp4$/i.test(finalName)) finalName = `${finalName.replace(/\.[a-z0-9]{2,5}$/i, "")}.mp4`;
      const key = sanitizeKey(`${folder}/${Date.now().toString(36)}-${finalName}`);
      const uploadId = await createMultipartUpload(cfg, key, contentType);
      let jobId: string | null = null;
      try {
        const admin = createAdminSupabase();
        const { data: job } = await admin
          .from("upload_jobs")
          .insert({
            admin_id: auth.user.id,
            media_type: body.mediaType === "series" ? "series" : "movie",
            upload_kind: target,
            file_key: key,
            title: body.title ? String(body.title).slice(0, 160) : null,
            status: "uploading",
          })
          .select("id")
          .single();
        jobId = job?.id ?? null;
      } catch {
        // job tracking is best-effort
      }
      return NextResponse.json({ ok: true, key, uploadId, jobId, contentType, partSize: partSizeFor(size), bucket: cfg.bucket });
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
      if (body.jobId) {
        try {
          const admin = createAdminSupabase();
          await admin.from("upload_jobs").update({ status: "analyzing", file_key: key }).eq("id", String(body.jobId));
        } catch {
          // ignore
        }
      }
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
