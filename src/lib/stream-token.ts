import crypto from "node:crypto";

/**
 * Short-lived signed tokens for the stream proxy.
 * The browser never sees a Filebase gateway or S3 URL; it only receives /api/stream/<token>.
 * Tokens cannot be forged and expire quickly. Optional binding to a user id / guest session.
 */
export type StreamPayload = {
  /** Upstream URL (gateway or direct link) */
  u: string;
  /** kind: v = video, s = subtitle */
  k: "v" | "s";
  /** expiry, unix seconds */
  e: number;
  /** user id or guest session id (for logging / optional binding) */
  sub?: string;
  /** max seconds allowed for this token (used by guest gate) */
  m?: number;
};

const SECRET = process.env.STREAM_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "moviefox-dev-stream-secret";

function b64url(input: Buffer | string) {
  return Buffer.from(input).toString("base64url");
}

function sign(data: string) {
  return crypto.createHmac("sha256", SECRET).update(data).digest("base64url");
}

export function signStream(payload: StreamPayload): string {
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

export function verifyStream(token: string): StreamPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as StreamPayload;
    if (!payload || !payload.u || !payload.k) return null;
    if (typeof payload.e !== "number" || payload.e * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export const STREAM_TTL_SECONDS = 4 * 60 * 60;
export const GUEST_WATCH_LIMIT_SECONDS = 30 * 60;

/** Build a token for an upstream URL. Guests get a shorter expiry aligned with the 30-minute gate. */
export function makeStreamUrl(upstreamUrl: string, opts: { kind?: "v" | "s"; sub?: string; guest?: boolean } = {}): string {
  if (!upstreamUrl) return "";
  const now = Math.floor(Date.now() / 1000);
  const ttl = opts.guest ? GUEST_WATCH_LIMIT_SECONDS + 120 : STREAM_TTL_SECONDS;
  const token = signStream({ u: upstreamUrl, k: opts.kind ?? "v", e: now + ttl, sub: opts.sub, m: opts.guest ? GUEST_WATCH_LIMIT_SECONDS : undefined });
  return `/api/stream/${token}`;
}
