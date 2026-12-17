import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { createServerSupabase, getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My Activity" };
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  content: string;
  created_at: string;
  movies: { slug: string; title: string; poster_url: string | null } | null;
};

export default async function ActivityPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/me/activity");

  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("comments")
    .select("id, content, created_at, movies(slug, title, poster_url)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(60);

  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.movies);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-36 pt-5 sm:px-6">
      <div className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Comments and likes</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">My Activity</h1>
      </div>

      {rows.length ? (
        <div className="space-y-3">
          {rows.map((r) => (
            <Link
              key={r.id}
              href={`/movie/${r.movies!.slug}`}
              className="block rounded-2xl border border-white/[0.06] bg-ink-850/70 p-4 transition hover:border-fox-500/40"
            >
              <p className="text-xs font-bold text-fox-300">{r.movies!.title}</p>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-white/75">{r.content}</p>
              <p className="mt-2 text-[11px] text-white/35">{new Date(r.created_at).toLocaleString()}</p>
            </Link>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-white/10 py-20 text-center">
          <MessageCircle className="h-7 w-7 text-white/25" />
          <p className="mt-3 font-display text-lg font-bold text-white/75">No activity yet</p>
          <p className="mt-1 text-sm text-white/40">Comments you post will show up here.</p>
        </div>
      )}
    </div>
  );
}
