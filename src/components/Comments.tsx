"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { createClientSupabase } from "@/lib/supabase/client";

type Item = {
  id: string;
  movie_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author: { username: string; display_name: string | null } | null;
};

function timeAgo(iso: string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function Comments({ movieId, userId }: { movieId: string; userId: string | null }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    const supabase = createClientSupabase();
    const { data: comments } = await supabase
      .from("comments")
      .select("id, movie_id, user_id, content, created_at")
      .eq("movie_id", movieId)
      .order("created_at", { ascending: false })
      .limit(50);

    type CommentRow = { id: string; movie_id: string; user_id: string; content: string; created_at: string };
    type ProfileRow = { id: string; username: string; display_name: string | null };
    const rows = (comments ?? []) as CommentRow[];
    const ids = Array.from(new Set(rows.map((c: CommentRow) => c.user_id)));
    let profiles: Record<string, { username: string; display_name: string | null }> = {};
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, username, display_name").in("id", ids);
      profiles = Object.fromEntries(((profs ?? []) as ProfileRow[]).map((p: ProfileRow) => [p.id, { username: p.username, display_name: p.display_name }]));
    }
    setItems(
      rows.map((c) => ({
        ...c,
        author: profiles[c.user_id] ?? null,
      }))
    );
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movieId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || busy) return;
    const content = text.trim();
    if (!content) return;
    setBusy(true);
    setError("");
    const supabase = createClientSupabase();
    const { error: err } = await supabase.from("comments").insert({ movie_id: movieId, user_id: userId, content });
    if (err) {
      setError("Could not post your comment. Please try again.");
    } else {
      setText("");
      await load();
    }
    setBusy(false);
  }

  async function remove(id: string) {
    const supabase = createClientSupabase();
    await supabase.from("comments").delete().eq("id", id).eq("user_id", userId as string);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center gap-2">
        <MessageCircle className="h-5 w-5 text-fox-400" />
        <h2 className="font-display text-lg font-bold tracking-tight">Comments</h2>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white/60">{items.length}</span>
      </div>

      {userId ? (
        <form onSubmit={submit} className="mb-4 flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            placeholder="Share your thoughts about this film…"
            className="h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            aria-label="Post comment"
            className="fox-gradient grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-950 transition hover:brightness-110 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      ) : (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/60">
          <span>Log in to join the conversation.</span>
          <Link href="/login" className="shrink-0 rounded-full bg-fox-500/15 px-3.5 py-1.5 text-xs font-bold text-fox-300">
            Log in
          </Link>
        </div>
      )}
      {error && <p className="mb-3 text-xs font-semibold text-rose-400">{error}</p>}

      <div className="space-y-2.5">
        {items.map((c) => (
          <div key={c.id} className="rounded-2xl border border-white/[0.06] bg-ink-850/70 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-white/85">
                {c.author?.display_name || c.author?.username || "MovieFox user"}
                <span className="ml-2 font-medium text-white/35">@{c.author?.username ?? "user"} · {timeAgo(c.created_at)}</span>
              </p>
              {userId === c.user_id && (
                <button onClick={() => remove(c.id)} aria-label="Delete comment" className="text-white/35 transition hover:text-rose-400">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-white/75">{c.content}</p>
          </div>
        ))}
        {!loading && items.length === 0 && (
          <p className="rounded-2xl border border-dashed border-white/10 py-8 text-center text-sm text-white/35">
            No comments yet. Be the first.
          </p>
        )}
        {loading && <div className="skeleton h-16 w-full rounded-2xl" />}
      </div>
    </section>
  );
}
