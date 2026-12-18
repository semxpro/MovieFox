"use client";

import { useState } from "react";
import { ArrowLeft, Check, Loader2, Save, X } from "lucide-react";
import { ImageField, SourcesEditor, SubtitlesEditor } from "@/components/admin/MediaFields";
import { areaCls, btnPrimary, cardCls, inputCls, labelCls, slugify, type FormState } from "@/components/admin/shared";
import { sourcePayload, subtitlePayload, validSources, validSubtitles } from "@/components/admin/payload";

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

  const slugBase = (form.slug || slugify(form.title || "movie")).replace(/[^a-z0-9-]/gi, "").toLowerCase() || "movie";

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
        download_enabled: form.download_enabled,
      },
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
          <p className="mt-1 text-sm text-white/45">Upload files to Filebase or attach direct links. Add dub tracks and subtitles below.</p>
        </div>
        <button type="submit" disabled={saving} className={`${btnPrimary} h-11 px-5 text-sm`}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving…" : editingId ? "Save changes" : "Publish movie"}
        </button>
      </div>

      {formError && <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">{formError}</p>}

      {/* Details */}
      <section className={`${cardCls} space-y-4 p-5`}>
        <h2 className="font-display text-lg font-bold">Details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls}>Title *</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="Film title" />
          </div>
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
            <label className={labelCls}>Runtime (minutes)</label>
            <input value={form.runtime_minutes} onChange={(e) => setForm({ ...form, runtime_minutes: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })} className={inputCls} placeholder="104" />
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

        <div className="grid gap-4 sm:grid-cols-2">
          <ImageField
            label="Poster / thumbnail"
            value={form.poster_url}
            onChange={(url) => setForm((f) => ({ ...f, poster_url: url }))}
            folder="thumbnails/posters"
            rowKey="movie-poster"
            targetLabel="Movie · poster"
          />
          <ImageField
            label="Backdrop image"
            value={form.backdrop_url}
            onChange={(url) => setForm((f) => ({ ...f, backdrop_url: url }))}
            folder="thumbnails/backdrops"
            rowKey="movie-backdrop"
            targetLabel="Movie · backdrop"
          />
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {(
            [
              ["featured", "Featured on hero"],
              ["trending", "Trending"],
              ["published", "Published"],
              ["download_enabled", "Allow download"],
            ] as const
          ).map(([key, label]) => (
            <button
              type="button"
              key={key}
              onClick={() => setForm({ ...form, [key]: !form[key] })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                form[key] ? "border-fox-500/60 bg-fox-500/15 text-fox-300" : "border-white/10 bg-white/5 text-white/50"
              }`}
            >
              {form[key] ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />} {label}
            </button>
          ))}
        </div>
      </section>

      {/* Video / dub tracks */}
      <section className={`${cardCls} space-y-4 p-5`}>
        <div>
          <h2 className="font-display text-lg font-bold">Video &amp; dub tracks</h2>
          <p className="text-xs text-white/45">
            Upload the full movie to Filebase or paste a direct link. Add one track per language or quality — for example Original, Bangla Dub or Hindi Dub. The default track plays first.
          </p>
        </div>
        <SourcesEditor
          sources={form.sources}
          onChange={(sources) => setForm((f) => ({ ...f, sources }))}
          folder={`movies/${slugBase}`}
          target="movie"
          titleHint={form.title || "Movie"}
          addLabel="Add track / dub"
        />
      </section>

      {/* Subtitles */}
      <section className={`${cardCls} space-y-4 p-5`}>
        <div>
          <h2 className="font-display text-lg font-bold">Subtitles</h2>
          <p className="text-xs text-white/45">Upload .vtt or .srt files to Filebase, or attach a direct subtitle link. The default track turns on automatically.</p>
        </div>
        <SubtitlesEditor
          subtitles={form.subtitles}
          onChange={(subtitles) => setForm((f) => ({ ...f, subtitles }))}
          folder={`subtitles/${slugBase}`}
          titleHint={form.title || "Movie"}
        />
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
