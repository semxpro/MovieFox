import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import MovieCard from "@/components/MovieCard";
import type { Movie, Series } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("cast_members").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ? `${data.name} · Cast` : "Cast" };
}

export default async function CastPage({ params }: Params) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: member } = await supabase.from("cast_members").select("id, name, profile_path, role").eq("id", id).maybeSingle();
  if (!member) notFound();

  const { data: links } = await supabase.from("title_cast").select("media_type, media_id, character_name, job").eq("cast_member_id", id).limit(60);
  const rows = (links ?? []) as { media_type: string; media_id: string; character_name: string | null; job: string | null }[];
  const movieIds = rows.filter((r) => r.media_type === "movie").map((r) => r.media_id);
  const seriesIds = rows.filter((r) => r.media_type === "series").map((r) => r.media_id);

  const [{ data: movies }, { data: series }] = await Promise.all([
    movieIds.length ? supabase.from("movies").select("*").in("id", movieIds).eq("published", true) : Promise.resolve({ data: [] }),
    seriesIds.length ? supabase.from("series").select("*").in("id", seriesIds).eq("published", true) : Promise.resolve({ data: [] }),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-5 sm:px-6">
      <div className="flex items-center gap-4">
        <span className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-ink-800">
          {member.profile_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={member.profile_path} alt={member.name} className="h-full w-full object-cover" />
          ) : (
            <span className="grid h-full w-full place-items-center font-display text-3xl font-bold text-white/40">{member.name.slice(0, 1)}</span>
          )}
        </span>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Cast &amp; crew</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{member.name}</h1>
          <p className="text-xs text-white/45">{[...new Set(rows.map((r) => r.job).filter(Boolean))].join(", ") || "Actor"}</p>
        </div>
      </div>

      {(movies ?? []).length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-display text-lg font-bold">Movies</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {((movies ?? []) as Movie[]).map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </div>
        </section>
      )}

      {(series ?? []).length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-display text-lg font-bold">Series</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {((series ?? []) as Series[]).map((s) => (
              <Link key={s.id} href={`/series/${s.slug}`} className="group block">
                <div className="aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-ink-800">
                  {s.poster_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.poster_url} alt={s.title} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                  ) : null}
                </div>
                <p className="mt-1.5 line-clamp-2 text-[13px] font-semibold text-white/85">{s.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!(movies ?? []).length && !(series ?? []).length && (
        <p className="mt-10 rounded-2xl border border-dashed border-white/10 py-12 text-center text-sm text-white/35">No published titles for this person yet.</p>
      )}
    </div>
  );
}
