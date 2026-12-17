import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase, getSessionUser } from "@/lib/supabase/server";
import MovieCard from "@/components/MovieCard";
import type { Movie } from "@/lib/types";

export const metadata: Metadata = { title: "My List" };
export const dynamic = "force-dynamic";

export default async function MyListPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/me/list");

  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("watchlist")
    .select("created_at, movies(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const movies = (data ?? []).map((row) => row.movies).filter(Boolean) as unknown as Movie[];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-5 sm:px-6">
      <div className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Saved</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">My List</h1>
        <p className="mt-1 text-sm text-white/50">{movies.length} title{movies.length === 1 ? "" : "s"} saved for later</p>
      </div>

      {movies.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {movies.map((m) => (
            <MovieCard key={m.id} movie={m} />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-white/10 py-20 text-center">
          <p className="font-display text-lg font-bold text-white/75">Your list is empty</p>
          <p className="mt-1 text-sm text-white/40">Tap “Add to list” on any film to save it here.</p>
        </div>
      )}
    </div>
  );
}
