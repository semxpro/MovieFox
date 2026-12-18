import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getFilebaseConfig, testFilebaseConnection } from "@/lib/filebase";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: "No access" }, { status: 401 });
  const cfg = await getFilebaseConfig();
  const result = await testFilebaseConnection(cfg);
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
