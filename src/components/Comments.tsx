"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Heart, MessageCircle, Send, Trash2 } from "lucide-react";
import { createClientSupabase } from "@/lib/supabase/client";

type Item = {
  id: string;
  movie_id: string;
  user_id: string;
  content: string;
  spoiler: boolean;
  likes: number;
  created_at: string;
  author: { username: string; display_name: string | null; avatar_url: string | null } | null;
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
  const [spoiler, setSpoiler] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<"latest" | "liked">("latest");
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClientSupabase();
    const { data: comments } = await supabase
      .from("comments")
      .select("id, movie_id, user_id, content, spoiler, likes, created_at")
      .eq("movie_id", movieId)
      .order("created_at", { ascending: false })
      .limit(80);

    type CommentRow = { id: string; movie_id: string; user_id: string; content: string; spoiler: boolean; likes: number; created_at: string };
    type ProfileRow = { id: string; username: string; display_name: string | null; avatar_url: string | null };
    const rows = (comments ?? []) as CommentRow[];
    const ids = Array.from(new Set(rows.map((c) => c.user_id)));
    let profiles: Record<string, { username: string; display_name: string | null; avatar_url: string | null }> = {};
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, username, display_name, avatar_url").in("id", ids);
      profiles = Object.fromEntries(((profs ?? []) as ProfileRow[]).map((p) => [p.id, { username: p.username, display_name: p.display_name, avatar_url: p.avatar_url }]));
    }
    if (userId && rows.length) {
      const { data: myLikes } = await supabase.from("comment_likes").select("comment_id").eq("user_id", userId).in("comment_id", rows.map((r) => r.id));
      setLiked(Object.fromEntries(((myLikes ?? []) as { comment_id: string }[]).map((l) => [l.comment_id, true])));
    }
    setItems(rows.map((c) => ({ ...c, author: profiles[c.user_id] ?? null })));
    setLoading(false);
  }, [movieId, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || busy) return;
    const content = text.trim();
    if (!content) return;
    setBusy(true);
    setError("");
    const supabase = createClientSupabase();
    const { error: err } = await supabase.from("comments").insert({ movie_id: movieId, user_id: userId, content, spoiler });
    if (err) setError("Could not post your comment. Please try again.");
    else {
      setText("");
      setSpoiler(false);
      await load();
    }
    setBusy(false);
  }

  async function remove(id: string) {
    const supabase = createClientSupabase();
    await supabase.from("comments").delete().eq("id", id).eq("user_id", userId as string);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function toggleLike(id: string) {
    if (!userId) return;
    const supabase = createClientSupabase();
    const isLiked = Boolean(liked[id]);
    setLiked((p) => ({ ...p, [id]: !isLiked }));
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, likes: Math.max(0, i.likes + (isLiked ? -1 : 1)) } : i)));
    if (isLiked) await supabase.from("comment_likes").delete().eq("comment_id", id).eq("user_id", userId);
    else await supabase.from("comment_likes").insert({ comment_id: id, user_id: userId });
  }

  const sorted = [...items].sort((a, b) => (sort === "liked" ? b.likes - a.likes || b.created_at.localeCompare(a.created_at) : b.created_at.localeCompare(a.created_at)));

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-fox-400" />
          <h2 className="font-display text-lg font-bold tracking-tight">Comments</h2>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white/60">{items.length}</span>
        </div>
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-0.5 text-[11px] font-bold">
          {(["latest", "liked"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setSort(s)} className={`rounded-full px-3 py-1.5 transition ${sort === s ? "bg-fox-500 text-ink-950" : "text-white/55 hover:text-white"}`}>
              {s === "latest" ? "Latest" : "Most liked"}
            </button>
          ))}
        </div>
      </div>

      {userId ? (
        <form onSubmit={submit} className="mb-4 space-y-2">
          <div className="flex items-center gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={2000}
              placeholder="Share your thoughts about this film…"
              className="h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-white/[0.05] px-4 text-sm outline-none transition focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
            />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Post comment" className="fox-gradient grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-950 transition hover:brightness-110 active:scale-95 disabled:opacity-40">
              <Send className="h-4 w-4" />
            </button>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-white/55">
            <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} className="h-4 w-4 accent-fox-500" />
            Contains spoilers (blurred for other users until they reveal it)
          </label>
        </form>
      ) : (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/60">
          <span>Log in to comment and like.</span>
          <Link href="/login" className="shrink-0 rounded-full bg-fox-500/15 px-3.5 py-1.5 text-xs font-bold text-fox-300">
            Log in
          </Link>
        </div>
      )}
      {error && <p className="mb-3 text-xs font-semibold text-rose-400">{error}</p>}

      <div className="space-y-2.5">
        {sorted.map((c) => {
          const hidden = c.spoiler && !revealed[c.id];
          return (
            <div key={c.id} className="rounded-2xl border border-white/[0.06] bg-ink-850/70 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 text-[11px] font-bold">
                    {c.author?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.author.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      (c.author?.display_name || c.author?.username || "M").slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <p className="line-clamp-1 text-xs font-bold text-white/85">
                    {c.author?.display_name || c.author?.username || "MovieFox user"}
                    <span className="ml-2 font-medium text-white/35">@{c.author?.username ?? "user"} · {timeAgo(c.created_at)}</span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {c.spoiler && (
                    <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">Spoiler</span>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleLike(c.id)}
                    disabled={!userId}
                    aria-label="Like comment"
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold transition ${liked[c.id] ? "bg-rose-500/15 text-rose-300" : "text-white/45 hover:bg-white/10 hover:text-white/80"}`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${liked[c.id] ? "fill-rose-400" : ""}`} /> {c.likes}
                  </button>
                  {userId === c.user_id && (
                    <button onClick={() => remove(c.id)} aria-label="Delete comment" className="text-white/35 transition hover:text-rose-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="relative mt-1.5">
                <p className={`whitespace-pre-wrap text-sm leading-relaxed text-white/75 transition ${hidden ? "select-none blur-[8px]" : ""}`}>{c.content}</p>
                {hidden && (
                  <button
                    type="button"
                    onClick={() => setRevealed((p) => ({ ...p, [c.id]: true }))}
                    className="absolute inset-0 flex items-center justify-center gap-1.5 rounded-lg bg-black/20 text-xs font-bold text-white/90"
                  >
                    <Eye className="h-4 w-4" /> Spoiler · tap to reveal
                  </button>
                )}
                {!hidden && c.spoiler && (
                  <button type="button" onClick={() => setRevealed((p) => ({ ...p, [c.id]: false }))} className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-white/40 hover:text-white/70">
                    <EyeOff className="h-3 w-3" /> Hide spoiler
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!loading && items.length === 0 && (
          <p className="rounded-2xl border border-dashed border-white/10 py-8 text-center text-sm text-white/35">No comments yet. Be the first.</p>
        )}
        {loading && <div className="skeleton h-16 w-full rounded-2xl" />}
      </div>
    </section>
  );
}
