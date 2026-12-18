import { createAdminSupabase } from "@/lib/supabase/admin";

export type ArchiveCredentials = {
  accessKey: string;
  secretKey: string;
  collection: string;
};

/**
 * Credentials are read from the admin panel storage settings first,
 * then from environment variables. Secrets never leave the server
 * unless an authenticated admin requests an upload.
 */
export async function getInternetArchiveCredentials(): Promise<ArchiveCredentials> {
  let accessKey = process.env.IA_ACCESS_KEY || "TLPboLHoxQl2g5FN";
  let secretKey = process.env.IA_SECRET_KEY || "wK1YbuHSyrK9rFrq";
  let collection = process.env.IA_COLLECTION || "opensource_movies";

  try {
    const admin = createAdminSupabase();
    const { data } = await admin.from("app_settings").select("value").eq("key", "storage").maybeSingle();
    const value = (data?.value ?? {}) as { ia_access_key?: string; ia_secret_key?: string; ia_collection?: string };
    if (value.ia_access_key) accessKey = value.ia_access_key;
    if (value.ia_secret_key) secretKey = value.ia_secret_key;
    if (value.ia_collection) collection = value.ia_collection;
  } catch {
    // fall back to env
  }

  return { accessKey, secretKey, collection };
}
