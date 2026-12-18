import crypto from "node:crypto";
import { createAdminSupabase } from "@/lib/supabase/admin";

export type FilebaseConfig = {
  accessKey: string;
  secretKey: string;
  bucket: string;
  endpoint: string;
  gatewayUrl: string;
  region: string;
};

export const FILEBASE_DEFAULTS = {
  bucket: "movie-fox",
  endpoint: "https://s3.filebase.io",
  gatewayUrl: "https://bright-teal-earwig.myfilebase.com",
  region: "auto",
};

export type StoredFilebaseConfig = {
  access_key?: string;
  secret_key?: string;
  bucket?: string;
  endpoint?: string;
  gateway_url?: string;
  region?: string;
};

/** Server-side config: env vars first, then values saved from Admin -> Storage. */
export async function getFilebaseConfig(): Promise<FilebaseConfig> {
  let accessKey = process.env.FILEBASE_ACCESS_KEY || "";
  let secretKey = process.env.FILEBASE_SECRET_KEY || "";
  let bucket = process.env.FILEBASE_BUCKET || FILEBASE_DEFAULTS.bucket;
  let endpoint = process.env.FILEBASE_ENDPOINT || FILEBASE_DEFAULTS.endpoint;
  let gatewayUrl = process.env.FILEBASE_GATEWAY_URL || FILEBASE_DEFAULTS.gatewayUrl;
  let region = process.env.FILEBASE_REGION || FILEBASE_DEFAULTS.region;

  try {
    const admin = createAdminSupabase();
    const { data } = await admin.from("app_settings").select("value").eq("key", "filebase").maybeSingle();
    const v = (data?.value ?? {}) as StoredFilebaseConfig;
    if (v.access_key) accessKey = v.access_key;
    if (v.secret_key) secretKey = v.secret_key;
    if (v.bucket) bucket = v.bucket;
    if (v.endpoint) endpoint = v.endpoint;
    if (v.gateway_url) gatewayUrl = v.gateway_url;
    if (v.region) region = v.region;
  } catch {
    // Rows missing or DB unreachable: keep env values.
  }

  return {
    accessKey,
    secretKey,
    bucket,
    endpoint: endpoint.replace(/\/+$/, ""),
    gatewayUrl: gatewayUrl.replace(/\/+$/, ""),
    region,
  };
}

export async function getStoredFilebaseConfig(): Promise<StoredFilebaseConfig> {
  try {
    const admin = createAdminSupabase();
    const { data } = await admin.from("app_settings").select("value").eq("key", "filebase").maybeSingle();
    return (data?.value ?? {}) as StoredFilebaseConfig;
  } catch {
    return {};
  }
}

export function gatewayUrlFor(cfg: Pick<FilebaseConfig, "gatewayUrl">, cid?: string | null): string {
  return cid ? `${cfg.gatewayUrl}/ipfs/${cid}` : "";
}

const ALLOWED_FOLDERS = new Set(["movies", "episodes", "dubs", "subtitles", "thumbnails", "branding", "series", "uploads"]);

export function sanitizeFolder(folder: string): string {
  const clean = (folder || "")
    .toLowerCase()
    .replace(/[^a-z0-9/_-]/g, "")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "");
  const top = clean.split("/")[0] || "";
  if (!ALLOWED_FOLDERS.has(top)) return "uploads";
  return clean.slice(0, 120) || "uploads";
}

export function safeFileName(name: string): string {
  const base = (name || "file").replace(/[\\/]+/g, "_").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").slice(-140);
  return base || "file";
}

/** Turn a client supplied key into a safe key under an allowed folder. */
export function sanitizeKey(key: string): string {
  const parts = (key || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter((p) => p && p !== "." && p !== "..")
    .map((p) => p.replace(/[^\w.\-]+/g, "_"));
  const folder = sanitizeFolder(parts[0] || "uploads");
  const rest = parts.slice(1).join("/");
  const safe = `${folder}/${rest || "file"}`.slice(0, 240);
  return safe;
}

// ---------------------------------------------------------------------------
// AWS Signature Version 4
// ---------------------------------------------------------------------------

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmac(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function rfc3986(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function amzDate(): { amz: string; date: string } {
  const now = new Date();
  const amz = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amz, date: amz.slice(0, 8) };
}

function signingKey(secret: string, date: string, region: string): Buffer {
  let k = hmac(`AWS4${secret}`, date);
  k = hmac(k, region);
  k = hmac(k, "s3");
  k = hmac(k, "aws4_request");
  return k;
}

function hostOf(endpoint: string): string {
  return new URL(endpoint).host;
}

function objectPath(cfg: FilebaseConfig, key: string): string {
  const encoded = key ? `/${key.split("/").map(rfc3986).join("/")}` : "";
  return `/${rfc3986(cfg.bucket)}${encoded}`;
}

type QueryMap = Record<string, string>;

function canonicalQuery(query: QueryMap): string {
  return Object.keys(query)
    .sort()
    .map((k) => `${rfc3986(k)}=${rfc3986(query[k])}`)
    .join("&");
}

/** Presigned URL for direct browser upload (PUT) or download (GET). */
export function presignUrl(
  cfg: FilebaseConfig,
  method: "GET" | "PUT" | "HEAD" | "DELETE",
  key: string,
  opts: { expires?: number; query?: QueryMap; contentType?: string } = {}
): string {
  if (!cfg.accessKey || !cfg.secretKey) throw new Error("Filebase keys are not configured.");
  const { amz, date } = amzDate();
  const host = hostOf(cfg.endpoint);
  const path = objectPath(cfg, key);
  const headers: Record<string, string> = { host };
  if (opts.contentType) headers["content-type"] = opts.contentType;
  const headerNames = Object.keys(headers).sort();
  const canonicalHeaders = headerNames.map((n) => `${n}:${headers[n].trim()}\n`).join("");
  const signedHeaders = headerNames.join(";");

  const query: QueryMap = {
    ...(opts.query || {}),
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.accessKey}/${date}/${cfg.region}/s3/aws4_request`,
    "X-Amz-Date": amz,
    "X-Amz-Expires": String(opts.expires ?? 3600),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  const qs = canonicalQuery(query);
  const canonicalRequest = [method, path, qs, canonicalHeaders, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const scope = `${date}/${cfg.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amz, scope, sha256Hex(canonicalRequest)].join("\n");
  const signature = crypto.createHmac("sha256", signingKey(cfg.secretKey, date, cfg.region)).update(stringToSign).digest("hex");
  return `${cfg.endpoint}${path}?${qs}&X-Amz-Signature=${signature}`;
}

async function s3Fetch(
  cfg: FilebaseConfig,
  method: string,
  key: string,
  query: QueryMap = {},
  body?: string | Buffer,
  extraHeaders: Record<string, string> = {}
): Promise<Response> {
  if (!cfg.accessKey || !cfg.secretKey) throw new Error("Filebase keys are not configured.");
  const { amz, date } = amzDate();
  const host = hostOf(cfg.endpoint);
  const path = objectPath(cfg, key);
  const payloadHash = sha256Hex(body ?? "");
  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amz,
    ...extraHeaders,
  };
  const headerNames = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const findHeader = (name: string) => {
    const found = Object.keys(headers).find((h) => h.toLowerCase() === name);
    return found ? headers[found] : "";
  };
  const canonicalHeaders = headerNames.map((n) => `${n}:${String(findHeader(n)).trim()}\n`).join("");
  const signedHeaders = headerNames.join(";");
  const qs = canonicalQuery(query);
  const canonicalRequest = [method, path, qs, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${date}/${cfg.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amz, scope, sha256Hex(canonicalRequest)].join("\n");
  const signature = crypto.createHmac("sha256", signingKey(cfg.secretKey, date, cfg.region)).update(stringToSign).digest("hex");
  const authHeader = `AWS4-HMAC-SHA256 Credential=${cfg.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const url = `${cfg.endpoint}${path}${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, {
    method,
    headers: { ...headers, Authorization: authHeader },
    body: body === undefined ? undefined : typeof body === "string" ? body : new Uint8Array(body),
    cache: "no-store",
  });
  return res;
}

// ---------------------------------------------------------------------------
// XML helpers
// ---------------------------------------------------------------------------

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#34;/g, '"')
    .replace(/&amp;/g, "&");
}

function xmlTag(text: string, tag: string): string {
  const m = text.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return m ? unescapeXml(m[1]) : "";
}

function xmlError(text: string): string {
  const code = text.match(/<Code>([^<]+)<\/Code>/)?.[1] ?? "";
  const message = text.match(/<Message>([^<]+)<\/Message>/)?.[1] ?? "";
  return [code, message].filter(Boolean).join(": ") || text.slice(0, 200);
}

async function readError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  return xmlError(text) || `Filebase request failed (status ${res.status}).`;
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

export type ListedFile = {
  key: string;
  name: string;
  size: number;
  lastModified: string;
  etag: string;
  cid: string | null;
  url: string;
};

export async function listObjects(
  cfg: FilebaseConfig,
  opts: { prefix?: string; delimiter?: string; maxKeys?: number; token?: string } = {}
): Promise<{ folders: { prefix: string; name: string }[]; files: ListedFile[]; truncated: boolean; nextToken: string }> {
  const query: QueryMap = { "list-type": "2", "max-keys": String(opts.maxKeys ?? 200) };
  if (opts.prefix) query.prefix = opts.prefix;
  if (opts.delimiter) query.delimiter = opts.delimiter;
  if (opts.token) query["continuation-token"] = opts.token;

  const res = await s3Fetch(cfg, "GET", "", query);
  if (!res.ok) throw new Error(await readError(res));
  const xml = await res.text();

  const folders: { prefix: string; name: string }[] = [];
  const commonBlock = xml.match(/<CommonPrefixes>([\s\S]*?)<\/CommonPrefixes>/g) ?? [];
  for (const block of commonBlock) {
    const prefix = xmlTag(block, "Prefix");
    if (!prefix) continue;
    folders.push({ prefix, name: prefix.replace(/\/$/, "").split("/").pop() || prefix });
  }

  const files: ListedFile[] = [];
  const contents = xml.match(/<Contents>([\s\S]*?)<\/Contents>/g) ?? [];
  for (const block of contents) {
    const key = xmlTag(block, "Key");
    if (!key || key.endsWith("/")) continue;
    files.push({
      key,
      name: key.split("/").pop() || key,
      size: Number(xmlTag(block, "Size") || 0),
      lastModified: xmlTag(block, "LastModified"),
      etag: xmlTag(block, "ETag").replace(/"/g, ""),
      cid: null,
      url: "",
    });
  }

  return { folders, files, truncated: xmlTag(xml, "IsTruncated") === "true", nextToken: xmlTag(xml, "NextContinuationToken") };
}

export async function headObject(
  cfg: FilebaseConfig,
  key: string
): Promise<{ exists: boolean; size: number; contentType: string; cid: string; etag: string }> {
  const res = await s3Fetch(cfg, "HEAD", key);
  if (!res.ok) return { exists: false, size: 0, contentType: "", cid: "", etag: "" };
  return {
    exists: true,
    size: Number(res.headers.get("content-length") || 0),
    contentType: res.headers.get("content-type") || "",
    cid: res.headers.get("x-amz-meta-cid") || "",
    etag: (res.headers.get("etag") || "").replace(/"/g, ""),
  };
}

/** Add CID + gateway URL to listed files (parallel HEAD requests, capped). */
export async function withGatewayLinks(cfg: FilebaseConfig, files: ListedFile[]): Promise<ListedFile[]> {
  const out: ListedFile[] = [];
  const queue = [...files];
  async function worker() {
    for (;;) {
      const f = queue.shift();
      if (!f) return;
      try {
        const head = await headObject(cfg, f.key);
        f.cid = head.cid || null;
        f.url = head.cid ? gatewayUrlFor(cfg, head.cid) : presignUrl(cfg, "GET", f.key, { expires: 3600 });
        if (head.size && !f.size) f.size = head.size;
      } catch {
        // keep entry without link
      }
      out.push(f);
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, files.length) }, () => worker()));
  return out;
}

export async function deleteObject(cfg: FilebaseConfig, key: string): Promise<void> {
  const res = await s3Fetch(cfg, "DELETE", key);
  if (!res.ok && res.status !== 404) throw new Error(await readError(res));
}

export async function deletePrefix(cfg: FilebaseConfig, prefix: string): Promise<number> {
  let removed = 0;
  let token = "";
  for (let i = 0; i < 50; i++) {
    const listed = await listObjects(cfg, { prefix, maxKeys: 500, token: token || undefined });
    for (const f of listed.files) {
      await deleteObject(cfg, f.key);
      removed++;
    }
    if (!listed.truncated || !listed.nextToken) break;
    token = listed.nextToken;
  }
  return removed;
}

export async function createMultipartUpload(cfg: FilebaseConfig, key: string, contentType: string): Promise<string> {
  const res = await s3Fetch(cfg, "POST", key, { uploads: "" }, "", contentType ? { "content-type": contentType } : {});
  if (!res.ok) throw new Error(await readError(res));
  const xml = await res.text();
  const uploadId = xmlTag(xml, "UploadId");
  if (!uploadId) throw new Error("Filebase did not return an upload id.");
  return uploadId;
}

export function presignUploadPart(
  cfg: FilebaseConfig,
  key: string,
  uploadId: string,
  partNumber: number
): string {
  return presignUrl(cfg, "PUT", key, { expires: 21600, query: { partNumber: String(partNumber), uploadId } });
}

export async function listUploadParts(
  cfg: FilebaseConfig,
  key: string,
  uploadId: string
): Promise<{ partNumber: number; etag: string; size: number }[]> {
  const res = await s3Fetch(cfg, "GET", key, { uploadId });
  if (!res.ok) return [];
  const xml = await res.text();
  const parts = xml.match(/<Part>([\s\S]*?)<\/Part>/g) ?? [];
  return parts
    .map((p) => ({
      partNumber: Number(xmlTag(p, "PartNumber") || 0),
      etag: xmlTag(p, "ETag"),
      size: Number(xmlTag(p, "Size") || 0),
    }))
    .filter((p) => p.partNumber > 0);
}

export async function completeMultipartUpload(
  cfg: FilebaseConfig,
  key: string,
  uploadId: string,
  parts: { partNumber: number; etag: string }[]
): Promise<{ cid: string; etag: string; location: string }> {
  const sorted = [...parts].sort((a, b) => a.partNumber - b.partNumber);
  const body =
    `<CompleteMultipartUpload>${sorted
      .map((p) => `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${p.etag.replace(/"/g, "&quot;")}</ETag></Part>`)
      .join("")}</CompleteMultipartUpload>`;
  const res = await s3Fetch(cfg, "POST", key, { uploadId }, body, { "content-type": "application/xml" });
  if (!res.ok) throw new Error(await readError(res));
  const xml = await res.text();
  let cid = xmlTag(xml, "CID") || xmlTag(xml, "Cid");
  const etag = xmlTag(xml, "ETag").replace(/"/g, "");
  const location = xmlTag(xml, "Location");
  if (!cid) {
    const head = await headObject(cfg, key);
    cid = head.cid;
  }
  return { cid, etag, location };
}

export async function abortMultipartUpload(cfg: FilebaseConfig, key: string, uploadId: string): Promise<void> {
  try {
    await s3Fetch(cfg, "DELETE", key, { uploadId });
  } catch {
    // ignore: upload may already be gone
  }
}

export async function testFilebaseConnection(cfg: FilebaseConfig): Promise<{ ok: boolean; message: string; objectCount?: number }> {
  if (!cfg.accessKey || !cfg.secretKey) {
    return { ok: false, message: "Filebase keys are not configured. Add them in Storage settings." };
  }
  try {
    const listed = await listObjects(cfg, { maxKeys: 1 });
    return {
      ok: true,
      message: `Connected to bucket “${cfg.bucket}”.`,
      objectCount: listed.files.length,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not reach Filebase." };
  }
}
