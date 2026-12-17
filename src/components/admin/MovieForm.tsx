"use client";

import { useState } from "react";
import { ArrowLeft, Check, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import ArchiveTools from "@/components/admin/ArchiveTools";
import { inputCls, labelCls, type FormState, type SourceRow } from "@/components/admin/shared";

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

  function updateSource(key: string, patch: Partial<SourceRow>) {
    setForm((f) => ({ ...f, sources: f.sources.map((s) => (s.key === key ? { ...s, ...patch } : s)) }));
  }

  function addEmptySource() {
    setForm((f) => ({
      ...f,
      sources: [
        ...f.sources,
        {
          key: `s_${Date.now()}`,
          label: "720p",
          quality: "HD",
          language: "Original",
          url: "",
          subtitle_url: "",
          subtitle_label: "",
          is_default: false,
          sort: f.sources.length + 1,
        },
      ],
    }));
  }

  function removeSource(key: string) {
    setForm((f) => ({ ...f, sources: f.sources.filter((s) => s.key !== key) }));
  }

  function addArchiveVideo(v: { name: string; url: string }) {
    const existing = form.sources.filter((s) => s.url.trim());
    const low = /512kb/i.test(v.name);
    setForm((f) => ({
      ...f,
      sources: [
        ...existing,
        {
          key: `s_${Date.now()}`,
          label: low ? "480p" : "1080p",
          quality: low ? "SD" : "HD",
          language: "Original",
          url: v.url,
          subtitle_url: "",
          subtitle_label: "",
          is_default: existing.length === 0,
          sort: existing.length + 1,
        },
      ],
    }));
  }

  function attachSubtitle(url: string) {
    const first = form.sources[0];
    if (!first) return;
    updateSource(first.key, { subtitle_url: url, subtitle_label: "English" });
  }

  async function saveMovie(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!form.title.trim()) return setFormError("Title is required.");
    const validSources = form.sources.filter((s) => /^https?:\/\//i.test(s.url.trim()));
    if (!validSources.length) return setFormError("Add at least one valid video URL (http/https).");

    setSaving(true);
    const payload = {
      movie: {
        ...(editingId ? { id: editingId } : {}),
        ...form,
        genres: form.genres.split(",").map((g) => g.trim()).filter(Boolean),
        languages: form.languages.split(",").map((g) => g.trim()).filter(Boolean),
      },
      sources: validSources.map((s, i) => ({
        label: s.label.trim() || "HD",
        quality: s.quality.trim() || null,
        language: s.language.trim() || "Original",
        url: s.url.trim(),
        subtitle_url: s.subtitle_url.trim() || null,
        subtitle_label: s.subtitle_label.trim() || null,
        is_default: s.is_default || i === 0,
        sort: i + 1,
      })),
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
    <form onSubmit={saveMovie} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-white/50 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to movies
          </button>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{editingId ? "Edit movie" : "Add a movie"}</h1>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="fox-gradient inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving…" : editingId ? "Save changes" : "Publish movie"}
        </button>
      </div>

      {formError && (
        <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">{formError}</p>
      )}

      {/* Basics */}
      <section className="glass space-y-4 rounded-3xl p-5">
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
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as "movie" | "short" })}
              className={inputCls}
            >
              <option value="movie">Movie</option>
              <option value="short">Short</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
              className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-3 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20"
              placeholder="Short synopsis shown on the home and movie pages"
            />
          </div>
          <div>
            <label className={labelCls}>Year</label>
            <input
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })}
              className={inputCls}
              placeholder="2025"
            />
          </div>
          <div>
            <label className={labelCls}>Rating (0–10)</label>
            <input
              value={form.rating}
              onChange={(e) => setForm({ ...form, rating: e.target.value.replace(/[^0-9.]/g, "").slice(0, 4) })}
              className={inputCls}
              placeholder="7.8"
            />
          </div>
          <div>
            <label className={labelCls}>Runtime (minutes)</label>
            <input
              value={form.runtime_minutes}
              onChange={(e) => setForm({ ...form, runtime_minutes: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })}
              className={inputCls}
              placeholder="104"
            />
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
            <input value={form.languages} onChange={(e) => setForm({ ...form, languages: e.target.value })} className={inputCls} placeholder="English, Hindi" />
          </div>
          <div>
            <label className={labelCls}>Poster URL</label>
            <input value={form.poster_url} onChange={(e) => setForm({ ...form, poster_url: e.target.value })} className={inputCls} placeholder="https://…/poster.jpg" />
          </div>
          <div>
            <label className={labelCls}>Backdrop URL</label>
            <input value={form.backdrop_url} onChange={(e) => setForm({ ...form, backdrop_url: e.target.value })} className={inputCls} placeholder="https://…/backdrop.jpg" />
          </div>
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

      {/* Sources */}
      <section className="glass space-y-3 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Video sources</h2>
            <p className="text-xs text-white/45">Each source is a quality or language version. The first is the default.</p>
          </div>
          <button
            type="button"
            onClick={addEmptySource}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-bold text-white/75 hover:bg-white/10"
          >
            <Plus className="h-3.5 w-3.5" /> Add source
          </button>
        </div>

        {form.sources.map((s, idx) => (
          <div key={s.key} className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/40">Source {idx + 1}</span>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/55">
                  <input
                    type="checkbox"
                    checked={s.is_default}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sources: form.sources.map((x) => ({ ...x, is_default: x.key === s.key ? e.target.checked : false })),
                      })
                    }
                    className="accent-fox-500"
                  />
                  Default
                </label>
                {form.sources.length > 1 && (
                  <button type="button" onClick={() => removeSource(s.key)} aria-label="Remove source" className="text-white/40 hover:text-rose-400">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className={labelCls}>Label</label>
                <input value={s.label} onChange={(e) => updateSource(s.key, { label: e.target.value })} className={inputCls} placeholder="1080p" />
              </div>
              <div>
                <label className={labelCls}>Quality</label>
                <input value={s.quality} onChange={(e) => updateSource(s.key, { quality: e.target.value })} className={inputCls} placeholder="HD / SD" />
              </div>
              <div>
                <label className={labelCls}>Language</label>
                <input
                  value={s.language}
                  onChange={(e) => updateSource(s.key, { language: e.target.value })}
                  className={inputCls}
                  placeholder="Original / Hindi dub"
                />
              </div>
              <div className="sm:col-span-3">
                <label className={labelCls}>Video URL *</label>
                <input
                  value={s.url}
                  onChange={(e) => updateSource(s.key, { url: e.target.value })}
                  className={inputCls}
                  placeholder="https://archive.org/download/…/movie.mp4"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Subtitle URL (.vtt, optional)</label>
                <input
                  value={s.subtitle_url}
                  onChange={(e) => updateSource(s.key, { subtitle_url: e.target.value })}
                  className={inputCls}
                  placeholder="https://…/subtitles.vtt"
                />
              </div>
              <div>
                <label className={labelCls}>Subtitle label</label>
                <input
                  value={s.subtitle_label}
                  onChange={(e) => updateSource(s.key, { subtitle_label: e.target.value })}
                  className={inputCls}
                  placeholder="English"
                />
              </div>
            </div>
          </div>
        ))}
      </section>

      <ArchiveTools
        form={form}
        onFill={(patch) => setForm((f) => ({ ...f, ...patch }))}
        onAddVideo={addArchiveVideo}
        onAttachSubtitle={attachSubtitle}
      />

      <div className="flex justify-end gap-2 pb-10">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-12 items-center rounded-full border border-white/10 bg-white/5 px-5 text-sm font-bold text-white/70"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="fox-gradient inline-flex h-12 items-center gap-2 rounded-full px-7 text-sm font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving…" : editingId ? "Save changes" : "Publish movie"}
        </button>
      </div>
    </form>
  );
}
