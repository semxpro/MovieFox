import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getInternetArchiveCredentials } from "@/lib/storage";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });

  const creds = await getInternetArchiveCredentials();
  if (!creds.accessKey || !creds.secretKey) {
    return NextResponse.json(
      { ok: false, error: "Internet Archive keys are not configured. Add them in server env (IA_ACCESS_KEY, IA_SECRET_KEY) or in Storage settings." },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(
      `https://s3.us.archive.org/?check_limits=1&accesskey=${encodeURIComponent(creds.accessKey)}`,
      {
        headers: { Authorization: `LOW ${creds.accessKey}:${creds.secretKey}` },
        cache: "no-store",
      }
    );
    const text = await res.text();
    const code = text.match(/<Code>([^<]+)<\/Code>/)?.[1] ?? "";
    const message = text.match(/<Message>([^<]+)<\/Message>/)?.[1] ?? "";

    if (res.ok) {
      return NextResponse.json({ ok: true, message: "Keys are valid. Internet Archive accepted the login." });
    }
    if (/InvalidAccessKeyId|SignatureDoesNotMatch|InvalidAccessKey/i.test(code) || res.status === 401 || res.status === 403) {
      return NextResponse.json({
        ok: false,
        error: `Internet Archive rejected the keys${code ? ` (${code}: ${message})` : ""}. Copy fresh keys from archive.org/account/s3.php and save them again.`,
      });
    }
    return NextResponse.json({
      ok: false,
      error: `Unexpected reply from Internet Archive (status ${res.status}${code ? `, ${code}` : ""}).`,
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Could not reach Internet Archive. Check the server network and try again." }, { status: 502 });
  }
}
