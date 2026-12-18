"use client";

import { useMemo, useState } from "react";
import { Play, Star } from "lucide-react";
import VideoPlayer from "@/components/VideoPlayer";
import Link from "next/link";
import type { CastRef, Episode, MovieSource, Season, Series, SubtitleTrack } from "@/lib/types";

type Props = {
  cast?: CastRef[];
  series: Series;
  seasons: Season[];
  episodes: Episode[];
  sources: MovieSource[];
  subtitles: SubtitleTrack[];
  features: { playerScrubPreview: boolean; playerScreenLock: boolean; playerAutoNext: boolean };
};

export default function SeriesWatch({ series, seasons, episodes, sources, subtitles, features, cast = [] }: Props) {
  const sortedSeasons = useMemo(() => [...seasons].sort((a, b) => a.season_number - b.season_number), [seasons]);
  const [seasonId, setSeasonId] = useState(sortedSeasons[0]?.id ?? "");
  const seasonEpisodes = useMemo(
    () => episodes.filter((e) => e.season_id === seasonId).sort((a, b) => a.episode_number - b.episode_number),
    [episodes, seasonId]
  );
  const [episodeId, setEpisodeId] = useState(seasonEpisodes[0]?.id ?? "");
  const activeEpisode = episodes.find((e) => e.id === episodeId) ?? seasonEpisodes[0] ?? null;
  const activeSources = useMemo(
    () => sources.filter((s) => s.episode_id === activeEpisode?.id),
    [sources, activeEpisode?.id]
  );
  const activeSubtitles = useMemo(
    () => subtitles.filter((s) => s.episode_id === activeEpisode?.id),
    [subtitles, activeEpisode?.id]
  );
  const defaultSourceId = activeSources.find((s) => s.is_default)?.id ?? activeSources[0]?.id ?? "";
  const [sourceChoice, setSourceChoice] = useState<{ episodeId: string; id: string } | null>(null);
  const sourceId = sourceChoice && sourceChoice.episodeId === activeEpisode?.id ? sourceChoice.id : defaultSourceId;

  // Next episode across season boundaries
  const ordered = useMemo(
    () =>
      [...episodes].sort((a, b) => {
        const sa = sortedSeasons.find((s) => s.id === a.season_id)?.season_number ?? 0;
        const sb = sortedSeasons.find((s) => s.id === b.season_id)?.season_number ?? 0;
        return sa - sb || a.episode_number - b.episode_number;
      }),
    [episodes, sortedSeasons]
  );
  const idx = ordered.findIndex((e) => e.id === activeEpisode?.id);
  const nextEp = idx >= 0 ? ordered[idx + 1] ?? null : null;

  function selectEpisode(ep: Episode) {
    setSeasonId(ep.season_id);
    setEpisodeId(ep.id);
    setSourceChoice(null);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-36 pt-4 sm:px-6">
      {activeEpisode ? (
        <VideoPlayer
          key={activeEpisode.id}
          title={`${series.title} · S${sortedSeasons.find((s) => s.id === activeEpisode.season_id)?.season_number ?? 1}E${activeEpisode.episode_number} · ${activeEpisode.title}`}
          poster={activeEpisode.thumbnail_url || series.backdrop_url || series.poster_url}
          sources={activeSources}
          sourceId={sourceId}
          onSelectSource={(id) => setSourceChoice({ episodeId: activeEpisode.id, id })}
          subtitles={activeSubtitles}
          autoPlay
          features={{
            scrubPreview: features.playerScrubPreview,
            screenLock: features.playerScreenLock,
            autoNext: features.playerAutoNext,
          }}
          next={nextEp ? { label: "Next episode", title: nextEp.title, poster: nextEp.thumbnail_url, onClick: () => selectEpisode(nextEp) } : null}
        />
      ) : (
        <div className="flex aspect-video w-full items-center justify-center rounded-[26px] border border-white/10 bg-ink-850 text-sm text-white/50">
          No episodes with a playable source yet.
        </div>
      )}

      <section className="mt-5">
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{series.title}</h1>
        {cast.length > 0 && (
          <div className="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {cast.map((c) => (
              <Link key={`${c.id}-${c.job ?? "actor"}`} href={`/cast/${c.id}`} className="group w-[84px] shrink-0 text-center">
                <span className="mx-auto block h-[84px] w-[84px] overflow-hidden rounded-2xl border border-white/10 bg-ink-800">
                  {c.profile_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.profile_path} alt={c.name} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="grid h-full w-full place-items-center font-display text-xl font-bold text-white/40">{c.name.slice(0, 1)}</span>
                  )}
                </span>
                <span className="mt-1 line-clamp-2 block text-[11px] font-semibold text-white/80 group-hover:text-fox-300">{c.name}</span>
              </Link>
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-white/55">
          {series.rating ? (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Star className="h-3.5 w-3.5 fill-amber-300" /> {Number(series.rating).toFixed(1)}
            </span>
          ) : null}
          {series.year ? <span>{series.year}</span> : null}
          {series.country ? <span>{series.country}</span> : null}
          {(series.genres ?? []).slice(0, 3).map((g) => (
            <span key={g}>{g}</span>
          ))}
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide">Series</span>
        </div>
        {series.description ? <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/60">{series.description}</p> : null}
      </section>

      {sortedSeasons.length > 0 && (
        <section className="mt-6">
          <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto pb-1">
            {sortedSeasons.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSeasonId(s.id);
                  const first = episodes.filter((e) => e.season_id === s.id).sort((a, b) => a.episode_number - b.episode_number)[0];
                  setEpisodeId(first?.id ?? "");
                  setSourceChoice(null);
                }}
                className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition ${
                  s.id === seasonId ? "border-fox-500/60 bg-fox-500/15 text-fox-300" : "border-white/10 bg-white/[0.04] text-white/65 hover:bg-white/10"
                }`}
              >
                {s.title || `Season ${s.season_number}`}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            {seasonEpisodes.map((ep) => {
              const active = ep.id === activeEpisode?.id;
              const count = sources.filter((s) => s.episode_id === ep.id).length;
              return (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => selectEpisode(ep)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                    active ? "border-fox-500/50 bg-fox-500/10" : "border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.06]"
                  }`}
                >
                  <div className="relative h-[60px] w-[104px] shrink-0 overflow-hidden rounded-xl bg-ink-700">
                    {ep.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ep.thumbnail_url} alt={ep.title} className="h-full w-full object-cover" />
                    ) : null}
                    {active && (
                      <span className="absolute inset-0 grid place-items-center bg-black/40">
                        <Play className="h-5 w-5 fill-white text-white" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white/90">
                      E{ep.episode_number} · {ep.title}
                    </p>
                    {ep.description ? <p className="mt-0.5 line-clamp-1 text-xs text-white/45">{ep.description}</p> : null}
                    <p className="mt-1 text-[11px] text-white/35">
                      {ep.duration_minutes ? `${ep.duration_minutes} min` : "Episode"}
                      {count ? ` · ${count} track${count === 1 ? "" : "s"}` : " · No source yet"}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
