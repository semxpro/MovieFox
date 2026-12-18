"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Clapperboard, Loader2, Save, Sparkles, Star, Users, X } from "lucide-react";
import { ImageField, SourcesEditor, SubtitlesEditor } from "@/components/admin/MediaFields";
import { areaCls, btnPrimary, cardCls, inputCls, labelCls, slugify, type FormState } from "@/components/admin/shared";
import { sourcePayload, subtitlePayload, validSources, validSubtitles } from "@/components/admin/payload";
import { useUploadJobs } from "@/lib/upload-manager";

type CastItem = { tmdb_id: number | null; name: string; character: string; profile_path: string | null };
type Analysis = {
  tmdb_id: number;
  media_type: string;
  title: string;
  overview: string;
  year: string;
  rating: string;
  runtime_minutes: string;
  genres: string[];
  languages: string[];
  country: string;
  poster_url: string;
  backdrop_url: string;
  director: string;
  cast: CastItem[];
  cast_count: number;
  lead_actor: string;
};
type SearchItem = { id: number; media_type: string; title: string; year: string; rating: string; poster_url: string };

export default function MovieForm({
  editingId,
  initialForm,
  onCancel,
  onSaved,
}: {
  editingId: string | null;
  initialForm: FormState;
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<FormState>(initialForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [cast, setCast] = useState<CastItem[]>([]);
  const [tmdbId, setTmdbId] = useState<string>(initialForm.tmdb_id || "");

  // TMDB state
  const [matches, setMatches] = useState<SearchItem[]>([]);
  const [tmdbBusy, setTmdbBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [tmdbMsg, setTmdbMsg] = useState("");
  const [autoSearch, setAutoSearch] = useState(true);
  const titleTouched = useRef(initialForm.title);
  const lastAutoQuery = useRef("");
  const jobs = useUploadJobs();
  const autoAnalyzedRef = useRef("");

  const slugBase = (form.slug || slugify(form.title || "movie")).replace(/[^a-z0-9-]/gi, "").toLowerCase() || "movie";

  function applyAnalysis(a: Analysis, overwrite = true) {
    setForm((f) => ({
      ...f,
      title: overwrite || !f.title.trim() ? a.title || f.title : f.title,
      slug: f.slug || slugify(a.title || f.title),
      description: overwrite || !f.description.trim() ? a.overview || f.description : f.description,
      year: overwrite || !f.year ? a.year || f.year : f.year,
      rating: overwrite || !f.rating ? a.rating || f.rating : f.rating,
      runtime_minutes: overwrite || !f.runtime_minutes ? a.runtime_minutes || f.runtime_minutes : f.runtime_minutes,
      genres: overwrite || !f.genres.trim() ? (a.genres ?? []).join(", ") : f.genres,
      languages: f.languages || "English",
      country: overwrite || !f.country ? a.country || f.country : f.country,
      poster_url: overwrite || !f.poster_url ? a.poster_url || f.poster_url : f.poster_url,
      backdrop_url: overwrite || !f.backdrop_url ? a.backdrop_url || f.backdrop_url : f.backdrop_url,
      director: a.director || f.director || "",
    }));
    setCast(a.cast || []);
    setTmdbId(String(a.tmdb_id));
    setMatches([]);
  }

  // Auto-search TMDB while the admin types a title (debounced).
  useEffect(() => {
    if (!autoSearch) return;
    const q = form.title.trim();
    if (q.length < 3 || q === titleTouched.current) return;
    if (q === lastAutoQuery.current) return;
    const t = setTimeout(async () => {
      lastAutoQuery.current = q;
      try {
        const res = await fetch("/api/admin/tmdb", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "search", query: q, year: form.year || undefined }),
        });
        const json = await res.json();
        if (res.ok) setMatches((json.results ?? []).slice(0, 5));
      } catch {
        // ignore
      }
    }, 550);
    return () => clearTimeout(t);
  }, [form.title, form.year, autoSearch]);

  const runAnalyze = useCallback(
    async (query: string, opts: { silent?: boolean } = {}) => {
      const q = query.trim();
      if (q.length < 2 || analyzing) return;
      setAnalyzing(true);
      setTmdbMsg("");
      if (!opts.silent) setAnalyzing(true);
      try {
        const res = await fetch("/api/admin/tmdb", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "analyze", query: q, year: form.year || undefined, mediaType: "movie" }),
        });
        const json = await res.json();
        if (!res.ok) setTmdbMsg(json.error || "TMDB analysis failed.");
        else if (!json.analysis) setTmdbMsg("No TMDB match found. Fill the fields manually.");
        else {
          const a = json.analysis as Analysis;
          setAnalysis(a);
          applyAnalysis(a, false);
          setTmdbMsg(`Matched “${a.title}” on TMDB.`);
        }
      } catch {
        setTmdbMsg("Network error while analysing on TMDB.");
      }
      setAnalyzing(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [analyzing, form.year]
  );

  // Post-upload TMDB auto-analysis: as soon as a video upload finishes, analyse the title.
  const doneVideoJob = jobs.find((j) => j.status === "done" && ["movie", "dub", "episode"].includes(j.target));
  useEffect(() => {
    if (!doneVideoJob) return;
    const q = form.title.trim();
    if (q.length < 2 || analysis || analyzing) return;
    if (autoAnalyzedRef.current === q) return;
    autoAnalyzedRef.current = q;
    void runAnalyze(q, { silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneVideoJob?.id, doneVideoJob?.status]);

  async function pickMatch(item: SearchItem) {
    setTmdbBusy(true);
    setTmdbMsg("");
    try {
      const res = await fetch("/api/admin/tmdb", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "details", mediaType: item.media_type, id: item.id }),
      });
      const json = await res.json();
      if (res.ok && json.analysis) {
        const a = json.analysis as Analysis;
        setAnalysis(a);
        titleTouched.current = a.title;
        applyAnalysis(a, true);
        setTmdbMsg(`Loaded “${a.title}” with ${a.cast_count} cast members.`);
      } else setTmdbMsg(json.error || "Could not load TMDB details.");
    } catch {
      setTmdbMsg("Network error.");
    }
    setTmdbBusy(false);
  }

  async function saveMovie(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!form.title.trim()) return setFormError("Title is required.");
    const sources = validSources(form.sources);
    if (!sources.length) return setFormError("Add at least one video source (upload a file or paste a direct link).");

    setSaving(true);
    const payload = {
      movie: {
        ...(editingId ? { id: editingId } : {}),
        title: form.title.trim(),
        slug: form.slug.trim(),
        description: form.description,
        poster_url: form.poster_url,
        backdrop_url: form.backdrop_url,
        year: form.year,
        rating: form.rating,
        runtime_minutes: form.runtime_minutes,
        genres: form.genres.split(",").map((g) => g.trim()).filter(Boolean),
        languages: form.languages.split(",").map((g) => g.trim()).filter(Boolean),
        country: form.country,
        trailer_url: form.trailer_url,
        type: form.type,
        featured: form.featured,
        trending: form.trending,
        published: form.published,
        download_enabled: false,
        director: form.director || "",
        tmdb_id: tmdbId || form.tmdb_id || "",
      },
      cast,
      analysis: analysis ?? undefined,
      sources: sources.map(sourcePayload),
      subtitles: validSubtitles(form.subtitles).map(subtitlePayload),
    };

    try {
      const res = await fetch("/api/admin/movies", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || "Could not save the movie.");
        setSaving(false);
        return;
      }
      setSaving(false);
      onSaved(editingId ? "Movie updated." : "Movie published.");
    } catch {
      setFormError("Network error. Please try again.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={saveMovie} className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" onClick={onCancel} className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-white/50 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to movies
          </button>
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{editingId ? "Edit movie" : "Add a movie"}</h1>
          <p className="mt-1 text-sm text-white/45">Type a title to auto-fill from TMDB. Video files upload to Filebase S3 in the background.</p>
        </div>
        <button type="submit" disabled={saving} className={`${btnPrimary} h-11 px-5 text-sm`}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving…" : editingId ? "Save changes" : "Publish movie"}
        </button>
      </div>

      {formError && <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">{formError}</p>}

      {/* Details */}
      <section className={`${cardCls} space-y-4 p-5`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">Details</h2>
          <button
            type="button"
            onClick={() => void runAnalyze(form.title)}
            disabled={analyzing || form.title.trim().length < 2}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-fox-500/40 bg-fox-500/10 px-3.5 text-xs font-bold text-fox-300 transition hover:bg-fox-500/20 disabled:opacity-40"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {analyzing ? "Analyzing on TMDB…" : "Analyze on TMDB"}
          </button>
        </div>

        <div className="relative sm:col-span-2">
          <label className={labelCls}>Title *</label>
          <input
            value={form.title}
            onChange={(e) => {
              titleTouched.current = "";
              setForm({ ...form, title: e.target.value });
            }}
            className={inputCls}
            placeholder="Start typing a film title for TMDB auto-fill…"
            autoComplete="off"
          />
          {matches.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-2xl border border-white/10 bg-ink-850/98 p-1.5 shadow-2xl backdrop-blur-2xl">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">TMDB matches · click to auto-fill</span>
                <button type="button" onClick={() => setMatches([])} aria-label="Close matches" className="text-white/40 hover:text-white">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {matches.map((m) => (
                <button
                  key={`${m.media_type}-${m.id}`}
                  type="button"
                  onClick={() => void pickMatch(m)}
                  disabled={tmdbBusy}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-white/10"
                >
                  <span className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-ink-700">
                    {m.poster_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.poster_url} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 text-sm font-bold text-white/90">{m.title}</span>
                    <span className="block text-[11px] text-white/45">{[m.year, m.rating ? `★ ${m.rating}` : "", m.media_type === "tv" ? "TV" : "Movie"].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          {tmdbMsg && <p className="mt-1.5 text-[11px] font-semibold text-fox-300">{tmdbMsg}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Slug (URL)</label>
            <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} className={inputCls} placeholder="auto from title" />
          </div>
          <div>
            <label className={labelCls}>Type</label>
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as "movie" | "short" })} className={inputCls}>
              <option value="movie">Movie</option>
              <option value="short">Short</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Description</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className={areaCls} placeholder="Short synopsis shown on the home and movie pages" />
          </div>
          <div>
            <label className={labelCls}>Year</label>
            <input value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })} className={inputCls} placeholder="2025" />
          </div>
          <div>
            <label className={labelCls}>Rating (0–10)</label>
            <input value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value.replace(/[^0-9.]/g, "").slice(0, 4) })} className={inputCls} placeholder="7.8" />
          </div>
          <div>
            <label className={labelCls}>Runtime (minutes) · auto-detected from video</label>
            <input value={form.runtime_minutes} onChange={(e) => setForm({ ...form, runtime_minutes: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })} className={inputCls} placeholder="Auto from the uploaded file" />
          </div>
          <div>
            <label className={labelCls}>Director</label>
            <input value={form.director} onChange={(e) => setForm({ ...form, director: e.target.value })} className={inputCls} placeholder="Director name" />
          </div>
          <div>
            <label className={labelCls}>Country</label>
            <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className={inputCls} placeholder="United States" />
          </div>
          <div>
            <label className={labelCls}>Genres (comma separated)</label>
            <input value={form.genres} onChange={(e) => setForm({ ...form, genres: e.target.value })} className={inputCls} placeholder="Action, Thriller" />
          </div>
          <div>
            <label className={labelCls}>Languages (comma separated)</label>
            <input value={form.languages} onChange={(e) => setForm({ ...form, languages: e.target.value })} className={inputCls} placeholder="English, Bangla Dub" />
          </div>
          <div>
            <label className={labelCls}>Trailer URL (optional)</label>
            <input value={form.trailer_url} onChange={(e) => setForm({ ...form, trailer_url: e.target.value })} className={inputCls} placeholder="https://…/trailer.mp4" />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-white/45">
          <input type="checkbox" checked={autoSearch} onChange={(e) => setAutoSearch(e.target.checked)} className="accent-fox-500" />
          Auto-search TMDB while I type the title
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <ImageField label="Poster / thumbnail" value={form.poster_url} onChange={(url) => setForm((f) => ({ ...f, poster_url: url }))} folder="thumbnails/posters" rowKey="movie-poster" targetLabel="Movie · poster" />
          <ImageField label="Backdrop image" value={form.backdrop_url} onChange={(url) => setForm((f) => ({ ...f, backdrop_url: url }))} folder="thumbnails/backdrops" rowKey="movie-backdrop" targetLabel="Movie · backdrop" />
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {(
            [
              ["featured", "Featured on hero"],
              ["trending", "Trending"],
              ["published", "Published"],
            ] as const
          ).map(([key, label]) => (
            <button
              type="button"
              key={key}
              onClick={() => setForm({ ...form, [key]: !form[key] })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition ${form[key] ? "border-fox-500/60 bg-fox-500/15 text-fox-300" : "border-white/10 bg-white/5 text-white/50"}`}
            >
              {form[key] ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />} {label}
            </button>
          ))}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-white/40">
            <X className="h-3.5 w-3.5" /> Downloads disabled
          </span>
        </div>
      </section>

      {/* TMDB analysis panel */}
      {(analyzing || analysis) && (
        <section className={`${cardCls} space-y-4 p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold">
              {analyzing ? <Loader2 className="h-4.5 w-4.5 animate-spin text-fox-400" /> : <Sparkles className="h-4.5 w-4.5 text-fox-400" />}
              {analyzing ? "Analyzing on TMDB…" : "TMDB auto-analysis"}
            </h2>
            {analysis && (
              <button type="button" onClick={() => applyAnalysis(analysis, true)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-fox-500/40 bg-fox-500/10 px-3.5 text-xs font-bold text-fox-300 hover:bg-fox-500/20">
                <Clapperboard className="h-3.5 w-3.5" /> Apply to form again
              </button>
            )}
          </div>
          {analyzing && (
            <div className="space-y-2">
              <div className="skeleton h-4 w-2/3 rounded" />
              <div className="skeleton h-4 w-1/2 rounded" />
              <p className="text-xs text-white/45">Matching title and year, then loading actors, director, genre, runtime, rating, poster and backdrop…</p>
            </div>
          )}
          {analysis && (
            <>
              <div className="flex gap-4">
                <div className="h-32 w-24 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-ink-800">
                  {analysis.poster_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={analysis.poster_url} alt={analysis.title} className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-xl font-extrabold text-white">{analysis.title} {analysis.year ? <span className="text-white/45">({analysis.year})</span> : null}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-bold">
                    {analysis.rating && <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-amber-300"><Star className="h-3 w-3 fill-amber-300" /> {analysis.rating}</span>}
                    {analysis.runtime_minutes && <span className="rounded-full bg-white/10 px-2.5 py-1 text-white/70">{analysis.runtime_minutes} min</span>}
                    <span className="inline-flex items-center gap-1 rounded-full bg-fox-500/15 px-2.5 py-1 text-fox-300"><Users className="h-3 w-3" /> {analysis.cast_count} actors</span>
                  </div>
                  <p className="mt-1.5 text-xs text-white/55">{analysis.genres.join(", ")}</p>
                  <p className="text-xs text-white/55">Director: <span className="font-semibold text-white/85">{analysis.director || "—"}</span></p>
                  <p className="text-xs text-fox-300">Lead / top actor: <span className="font-bold">{analysis.lead_actor || "—"}</span></p>
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-white/40">Cast ({cast.length})</p>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {cast.map((c, i) => (
                    <span key={`${c.name}-${i}`} className="flex w-24 shrink-0 flex-col items-center rounded-xl border border-white/[0.07] bg-white/[0.03] p-1.5 text-center">
                      <span className="h-16 w-16 overflow-hidden rounded-lg bg-ink-700">
                        {c.profile_path ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.profile_path} alt={c.name} className="h-full w-full object-cover" />
                        ) : null}
                      </span>
                      <span className="mt-1 line-clamp-2 text-[10px] font-bold text-white/85">{c.name}</span>
                      <span className="line-clamp-1 text-[9px] text-white/40">{c.character}</span>
                    </span>
                  ))}
                </div>
              </div>
              {analysis.backdrop_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={analysis.backdrop_url} alt="" className="h-28 w-full rounded-xl border border-white/10 object-cover sm:h-40" />
              )}
            </>
          )}
        </section>
      )}

      {/* Video / dub tracks */}
      <section className={`${cardCls} space-y-4 p-5`}>
        <div>
          <h2 className="font-display text-lg font-bold">Video &amp; dub tracks</h2>
          <p className="text-xs text-white/45">Upload files to Filebase S3 (stored as <code className="rounded bg-white/10 px-1">video/mp4</code>) or paste direct links. Uploads keep running in the background if you leave this page. Runtime is detected automatically from the first video file.</p>
        </div>
        <SourcesEditor
          sources={form.sources}
          onChange={(sources) => setForm((f) => ({ ...f, sources }))}
          folder={`movies/${slugBase}`}
          target="movie"
          titleHint={form.title || "Movie"}
          addLabel="Add track / dub"
          onVideoDuration={(minutes) => setForm((f) => (f.runtime_minutes ? f : { ...f, runtime_minutes: String(minutes) }))}
        />
      </section>

      {/* Subtitles */}
      <section className={`${cardCls} space-y-4 p-5`}>
        <div>
          <h2 className="font-display text-lg font-bold">Subtitles</h2>
          <p className="text-xs text-white/45">Upload .vtt or .srt files to Filebase, or attach a direct subtitle link. The player supports two subtitles at once, styling and sync offset.</p>
        </div>
        <SubtitlesEditor subtitles={form.subtitles} onChange={(subtitles) => setForm((f) => ({ ...f, subtitles }))} folder={`subtitles/${slugBase}`} titleHint={form.title || "Movie"} />
      </section>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="inline-flex h-11 items-center rounded-xl border border-white/10 bg-white/5 px-5 text-sm font-bold text-white/70">
          Cancel
        </button>
        <button type="submit" disabled={saving} className={`${btnPrimary} h-11 px-6 text-sm`}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving…" : editingId ? "Save changes" : "Publish movie"}
        </button>
      </div>
    </form>
  );
}
