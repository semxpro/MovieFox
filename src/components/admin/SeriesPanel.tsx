"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Loader2, Plus, Save, Trash2, Tv, X } from "lucide-react";
import { ImageField, SourcesEditor, SubtitlesEditor } from "@/components/admin/MediaFields";
import { ConfirmDialog, Toast, useToast } from "@/components/admin/ui";
import {
  areaCls,
  btnGhost,
  btnPrimary,
  cardCls,
  emptySource,
  inputCls,
  labelCls,
  slugify,
  uid,
  type SourceRow,
  type SubtitleRow,
} from "@/components/admin/shared";
import { sourcePayload, subtitlePayload, validSources, validSubtitles } from "@/components/admin/payload";
import type { Episode, MovieSource, Season, Series, SubtitleTrack } from "@/lib/types";

type EpisodeDraft = {
  key: string;
  episode_number: string;
  title: string;
  description: string;
  thumbnail_url: string;
  duration_minutes: string;
  air_date: string;
  sources: SourceRow[];
  subtitles: SubtitleRow[];
};

type SeasonDraft = {
  key: string;
  season_number: string;
  title: string;
  episodes: EpisodeDraft[];
};

type SeriesDraft = {
  id?: string;
  title: string;
  slug: string;
  description: string;
  poster_url: string;
  backdrop_url: string;
  year: string;
  rating: string;
  genres: string;
  languages: string;
  country: string;
  featured: boolean;
  trending: boolean;
  published: boolean;
  seasons: SeasonDraft[];
};

function newEpisode(num: number): EpisodeDraft {
  return {
    key: uid("ep"),
    episode_number: String(num),
    title: "",
    description: "",
    thumbnail_url: "",
    duration_minutes: "",
    air_date: "",
    sources: [emptySource({ is_default: true })],
    subtitles: [],
  };
}

function emptyDraft(): SeriesDraft {
  return {
    title: "",
    slug: "",
    description: "",
    poster_url: "",
    backdrop_url: "",
    year: "",
    rating: "",
    genres: "",
    languages: "English",
    country: "",
    featured: false,
    trending: true,
    published: true,
    seasons: [{ key: uid("sn"), season_number: "1", title: "Season 1", episodes: [newEpisode(1)] }],
  };
}

function sourceToRow(s: MovieSource): SourceRow {
  return {
    key: s.id,
    label: s.label,
    quality: s.quality ?? "",
    language: s.language,
    url: s.url,
    storage: s.storage === "filebase" ? "filebase" : "link",
    file_key: s.file_key ?? "",
    cid: s.cid ?? "",
    mime_type: s.mime_type ?? "",
    size_bytes: s.size_bytes ?? null,
    is_default: s.is_default,
    sort: s.sort,
  };
}

function subtitleToRow(s: SubtitleTrack): SubtitleRow {
  return {
    key: s.id,
    label: s.label,
    language: s.language,
    url: s.url,
    file_key: s.file_key ?? "",
    cid: s.cid ?? "",
    is_default: s.is_default,
    sort: s.sort,
  };
}

type Data = {
  series: Series[];
  seasons: Season[];
  episodes: Episode[];
  sources: MovieSource[];
  subtitles: SubtitleTrack[];
};

export default function SeriesPanel() {
  const [data, setData] = useState<Data>({ series: [], seasons: [], episodes: [], sources: [], subtitles: [] });
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<SeriesDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<Series | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast, show } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/series", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) {
        setData({
          series: json.series ?? [],
          seasons: json.seasons ?? [],
          episodes: json.episodes ?? [],
          sources: json.sources ?? [],
          subtitles: json.subtitles ?? [],
        });
      } else setError(json.error || "Could not load series.");
    } catch {
      setError("Network error while loading series.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openEdit(s: Series) {
    setError("");
    const seasons = data.seasons
      .filter((x) => x.series_id === s.id)
      .sort((a, b) => a.season_number - b.season_number)
      .map((sn) => ({
        key: sn.id,
        season_number: String(sn.season_number),
        title: sn.title ?? "",
        episodes: data.episodes
          .filter((e) => e.season_id === sn.id)
          .sort((a, b) => a.episode_number - b.episode_number)
          .map((ep) => ({
            key: ep.id,
            episode_number: String(ep.episode_number),
            title: ep.title,
            description: ep.description ?? "",
            thumbnail_url: ep.thumbnail_url ?? "",
            duration_minutes: ep.duration_minutes ? String(ep.duration_minutes) : "",
            air_date: ep.air_date ?? "",
            sources: data.sources.filter((x) => x.episode_id === ep.id).map(sourceToRow),
            subtitles: data.subtitles.filter((x) => x.episode_id === ep.id).map(subtitleToRow),
          })),
      }));

    setDraft({
      id: s.id,
      title: s.title,
      slug: s.slug,
      description: s.description ?? "",
      poster_url: s.poster_url ?? "",
      backdrop_url: s.backdrop_url ?? "",
      year: s.year ? String(s.year) : "",
      rating: s.rating != null ? String(s.rating) : "",
      genres: (s.genres ?? []).join(", "),
      languages: (s.languages ?? []).join(", "),
      country: s.country ?? "",
      featured: s.featured,
      trending: s.trending,
      published: s.published,
      seasons: seasons.length ? seasons : [{ key: uid("sn"), season_number: "1", title: "Season 1", episodes: [newEpisode(1)] }],
    });
  }

  function updateSeason(key: string, patch: Partial<SeasonDraft>) {
    setDraft((d) => (d ? { ...d, seasons: d.seasons.map((s) => (s.key === key ? { ...s, ...patch } : s)) } : d));
  }

  function updateEpisode(seasonKey: string, epKey: string, patch: Partial<EpisodeDraft>) {
    setDraft((d) =>
      d
        ? {
            ...d,
            seasons: d.seasons.map((s) =>
              s.key === seasonKey ? { ...s, episodes: s.episodes.map((e) => (e.key === epKey ? { ...e, ...patch } : e)) } : s
            ),
          }
        : d
    );
  }

  function addSeason() {
    setDraft((d) =>
      d
        ? {
            ...d,
            seasons: [
              ...d.seasons,
              { key: uid("sn"), season_number: String(d.seasons.length + 1), title: `Season ${d.seasons.length + 1}`, episodes: [newEpisode(1)] },
            ],
          }
        : d
    );
  }

  async function save() {
    if (!draft) return;
    if (!draft.title.trim()) return setError("Series title is required.");
    setSaving(true);
    setError("");
    const slugBase = (draft.slug || slugify(draft.title)).replace(/[^a-z0-9-]/gi, "").toLowerCase() || "series";
    const payload = {
      series: {
        ...(draft.id ? { id: draft.id } : {}),
        title: draft.title.trim(),
        slug: draft.slug.trim(),
        description: draft.description,
        poster_url: draft.poster_url,
        backdrop_url: draft.backdrop_url,
        year: draft.year,
        rating: draft.rating,
        genres: draft.genres.split(",").map((g) => g.trim()).filter(Boolean),
        languages: draft.languages.split(",").map((g) => g.trim()).filter(Boolean),
        country: draft.country,
        featured: draft.featured,
        trending: draft.trending,
        published: draft.published,
      },
      seasons: draft.seasons.map((sn, si) => ({
        season_number: Number(sn.season_number) || si + 1,
        title: sn.title || null,
        episodes: sn.episodes
          .filter((ep) => ep.title.trim())
          .map((ep, ei) => ({
            episode_number: Number(ep.episode_number) || ei + 1,
            title: ep.title.trim(),
            description: ep.description || null,
            thumbnail_url: ep.thumbnail_url || null,
            duration_minutes: ep.duration_minutes || null,
            air_date: ep.air_date || null,
            sources: validSources(ep.sources).map(sourcePayload),
            subtitles: validSubtitles(ep.subtitles).map(subtitlePayload),
          })),
      })),
    };
    void slugBase;

    try {
      const res = await fetch("/api/admin/series", {
        method: draft.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not save the series.");
        setSaving(false);
        return;
      }
      setSaving(false);
      setDraft(null);
      show(draft.id ? "Series updated." : "Series created.");
      await load();
    } catch {
      setError("Network error while saving.");
      setSaving(false);
    }
  }

  async function doDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/series?id=${encodeURIComponent(toDelete.id)}`, { method: "DELETE" });
      if (res.ok) {
        setData((prev) => ({ ...prev, series: prev.series.filter((x) => x.id !== toDelete.id) }));
        show("Series deleted.");
      } else show("Could not delete the series.", false);
    } catch {
      show("Network error.", false);
    }
    setDeleting(false);
    setToDelete(null);
  }

  if (draft) {
    const slugBase = (draft.slug || slugify(draft.title || "series")).replace(/[^a-z0-9-]/gi, "").toLowerCase() || "series";
    return (
      <div className="space-y-5 pb-28">
        <Toast toast={toast} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-white/50 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to series
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{draft.id ? "Edit series" : "Add a series"}</h1>
          </div>
          <button type="button" onClick={save} disabled={saving} className={`${btnPrimary} h-11 px-5 text-sm`}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? "Saving…" : draft.id ? "Save changes" : "Create series"}
          </button>
        </div>

        {error && <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">{error}</p>}

        <section className={`${cardCls} space-y-4 p-5`}>
          <h2 className="font-display text-lg font-bold">Series details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelCls}>Title *</label>
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={inputCls} placeholder="Series title" />
            </div>
            <div>
              <label className={labelCls}>Slug (URL)</label>
              <input value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} className={inputCls} placeholder="auto from title" />
            </div>
            <div>
              <label className={labelCls}>Year</label>
              <input value={draft.year} onChange={(e) => setDraft({ ...draft, year: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })} className={inputCls} placeholder="2025" />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Description</label>
              <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={3} className={areaCls} />
            </div>
            <div>
              <label className={labelCls}>Rating (0–10)</label>
              <input value={draft.rating} onChange={(e) => setDraft({ ...draft, rating: e.target.value.replace(/[^0-9.]/g, "").slice(0, 4) })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Country</label>
              <input value={draft.country} onChange={(e) => setDraft({ ...draft, country: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Genres (comma separated)</label>
              <input value={draft.genres} onChange={(e) => setDraft({ ...draft, genres: e.target.value })} className={inputCls} placeholder="Drama, Thriller" />
            </div>
            <div>
              <label className={labelCls}>Languages (comma separated)</label>
              <input value={draft.languages} onChange={(e) => setDraft({ ...draft, languages: e.target.value })} className={inputCls} placeholder="English, Bangla Dub" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ImageField label="Poster" value={draft.poster_url} onChange={(poster_url) => setDraft({ ...draft, poster_url })} folder="thumbnails/posters" rowKey="series-poster" targetLabel="Series · poster" />
            <ImageField label="Backdrop" value={draft.backdrop_url} onChange={(backdrop_url) => setDraft({ ...draft, backdrop_url })} folder="thumbnails/backdrops" rowKey="series-backdrop" targetLabel="Series · backdrop" />
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["featured", "Featured"],
                ["trending", "Trending"],
                ["published", "Published"],
              ] as const
            ).map(([key, label]) => (
              <button
                type="button"
                key={key}
                onClick={() => setDraft({ ...draft, [key]: !draft[key] })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                  draft[key] ? "border-fox-500/60 bg-fox-500/15 text-fox-300" : "border-white/10 bg-white/5 text-white/50"
                }`}
              >
                {draft[key] ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />} {label}
              </button>
            ))}
          </div>
        </section>

        {draft.seasons.map((sn, si) => (
          <section key={sn.key} className={`${cardCls} space-y-4 p-5`}>
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-28">
                <label className={labelCls}>Season #</label>
                <input value={sn.season_number} onChange={(e) => updateSeason(sn.key, { season_number: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) })} className={inputCls} />
              </div>
              <div className="min-w-40 flex-1">
                <label className={labelCls}>Season title</label>
                <input value={sn.title} onChange={(e) => updateSeason(sn.key, { title: e.target.value })} className={inputCls} placeholder={`Season ${si + 1}`} />
              </div>
              {draft.seasons.length > 1 && (
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, seasons: draft.seasons.filter((s) => s.key !== sn.key) })}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove season
                </button>
              )}
            </div>

            <div className="space-y-2">
              {sn.episodes.map((ep, ei) => (
                <details key={ep.key} className="group rounded-2xl border border-white/[0.08] bg-black/25">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3">
                    <ChevronDown className="h-4 w-4 shrink-0 text-white/40 transition group-open:rotate-180" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white/85">
                      E{ep.episode_number || ei + 1} · {ep.title || "Untitled episode"}
                    </span>
                    <span className="text-[11px] text-white/35">
                      {ep.sources.filter((s) => s.url).length} source{ep.sources.filter((s) => s.url).length === 1 ? "" : "s"}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        updateSeason(sn.key, { episodes: sn.episodes.filter((x) => x.key !== ep.key) });
                      }}
                      aria-label="Remove episode"
                      className="rounded-lg p-1 text-white/40 hover:bg-white/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </summary>
                  <div className="space-y-4 border-t border-white/[0.07] p-4">
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div>
                        <label className={labelCls}>Episode #</label>
                        <input
                          value={ep.episode_number}
                          onChange={(e) => updateEpisode(sn.key, ep.key, { episode_number: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) })}
                          className={inputCls}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className={labelCls}>Episode title *</label>
                        <input value={ep.title} onChange={(e) => updateEpisode(sn.key, ep.key, { title: e.target.value })} className={inputCls} placeholder="Episode title" />
                      </div>
                      <div>
                        <label className={labelCls}>Duration (min)</label>
                        <input
                          value={ep.duration_minutes}
                          onChange={(e) => updateEpisode(sn.key, ep.key, { duration_minutes: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Air date</label>
                        <input type="date" value={ep.air_date} onChange={(e) => updateEpisode(sn.key, ep.key, { air_date: e.target.value })} className={inputCls} />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelCls}>Description</label>
                        <input value={ep.description} onChange={(e) => updateEpisode(sn.key, ep.key, { description: e.target.value })} className={inputCls} />
                      </div>
                    </div>

                    <ImageField
                      label="Episode thumbnail"
                      value={ep.thumbnail_url}
                      onChange={(thumbnail_url) => updateEpisode(sn.key, ep.key, { thumbnail_url })}
                      folder="thumbnails/episodes"
                      rowKey={`ep-${ep.key}-thumb`}
                      targetLabel={`Episode ${ep.episode_number || ei + 1} · thumbnail`}
                    />

                    <div>
                      <h3 className="mb-2 font-display text-sm font-bold text-white/85">Episode video &amp; dub tracks</h3>
                      <SourcesEditor
                        sources={ep.sources}
                        onChange={(sources) => updateEpisode(sn.key, ep.key, { sources })}
                        folder={`episodes/${slugBase}/s${sn.season_number || si + 1}`}
                        target="episode"
                        titleHint={`${draft.title || "Series"} S${sn.season_number || si + 1}E${ep.episode_number || ei + 1}`}
                        addLabel="Add track / dub"
                      />
                    </div>

                    <div>
                      <h3 className="mb-2 font-display text-sm font-bold text-white/85">Episode subtitles</h3>
                      <SubtitlesEditor
                        subtitles={ep.subtitles}
                        onChange={(subtitles) => updateEpisode(sn.key, ep.key, { subtitles })}
                        folder={`subtitles/${slugBase}`}
                        titleHint={`${draft.title || "Series"} S${sn.season_number || si + 1}E${ep.episode_number || ei + 1}`}
                      />
                    </div>
                  </div>
                </details>
              ))}
              <button
                type="button"
                onClick={() =>
                  updateSeason(sn.key, {
                    episodes: [...sn.episodes, newEpisode(sn.episodes.length + 1)],
                  })
                }
                className={btnGhost}
              >
                <Plus className="h-3.5 w-3.5" /> Add episode
              </button>
            </div>
          </section>
        ))}

        <button type="button" onClick={addSeason} className={btnGhost}>
          <Plus className="h-3.5 w-3.5" /> Add season
        </button>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setDraft(null)} className={btnGhost}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={saving} className={`${btnPrimary} h-11 px-6 text-sm`}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? "Saving…" : draft.id ? "Save changes" : "Create series"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-28">
      <Toast toast={toast} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Catalog</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Series &amp; episodes</h1>
          <p className="mt-1 text-sm text-white/45">Create series, seasons and episodes with their own video tracks, dub audio and subtitles.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError("");
            setDraft(emptyDraft());
          }}
          className={btnPrimary}
        >
          <Plus className="h-3.5 w-3.5" /> Add series
        </button>
      </div>

      {error && <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">{error}</p>}

      {loading ? (
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
      ) : data.series.length === 0 ? (
        <div className={`${cardCls} py-16 text-center`}>
          <Tv className="mx-auto h-8 w-8 text-white/25" />
          <p className="mt-3 font-display text-lg font-bold text-white/80">No series yet</p>
          <p className="mt-1 text-sm text-white/40">Add a series and upload episodes to Filebase or attach direct links.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {data.series.map((s) => {
            const seasons = data.seasons.filter((x) => x.series_id === s.id);
            const eps = data.episodes.filter((x) => x.series_id === s.id);
            return (
              <div key={s.id} className={`${cardCls} flex flex-wrap items-center gap-3 p-3.5`}>
                <div className="h-[70px] w-[50px] shrink-0 overflow-hidden rounded-xl bg-white/5">
                  {s.poster_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.poster_url} alt={s.title} className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-white/90">{s.title}</p>
                    {s.featured && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">Featured</span>}
                    {s.trending && <span className="rounded-full bg-fox-500/15 px-2 py-0.5 text-[10px] font-bold text-fox-300">Trending</span>}
                    {!s.published && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/50">Draft</span>}
                  </div>
                  <p className="mt-1 text-xs text-white/40">
                    {[s.year, `${seasons.length} season${seasons.length === 1 ? "" : "s"}`, `${eps.length} episode${eps.length === 1 ? "" : "s"}`, `/series/${s.slug}`].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <button type="button" onClick={() => openEdit(s)} className={btnGhost}>
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setToDelete(s)}
                  aria-label={`Delete ${s.title}`}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/50 hover:border-rose-400/40 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title={`Delete “${toDelete?.title ?? ""}”?`}
        message="Every season, episode, source and subtitle in this series is deleted. This cannot be undone."
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={() => void doDelete()}
      />
    </div>
  );
}
