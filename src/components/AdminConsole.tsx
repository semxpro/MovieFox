"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Database, Film, Plus, RefreshCw, Trash2 } from "lucide-react";
import Logo from "@/components/Logo";
import MovieForm from "@/components/admin/MovieForm";
import StoragePanel from "@/components/admin/StoragePanel";
import { emptyForm, type FormState } from "@/components/admin/shared";
import type { Movie, MovieSource } from "@/lib/types";

export default function AdminConsole({ email }: { email: string }) {
  const [tab, setTab] = useState<"movies" | "storage">("movies");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [sources, setSources] = useState<MovieSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [initialForm, setInitialForm] = useState<FormState>(emptyForm);
  const [formKey, setFormKey] = useState(0);

  const loadMovies = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/movies", { cache: "no-store" });
      if (!res.ok) throw new Error("load failed");
      const json = await res.json();
      setMovies(json.movies ?? []);
      setSources(json.sources ?? []);
    } catch {
      setError("Could not load movies. Refresh the page or log in again.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMovies();
  }, [loadMovies]);

  function openNew() {
    setEditingId(null);
    setInitialForm(emptyForm());
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openEdit(m: Movie) {
    const ms = sources.filter((s) => s.movie_id === m.id);
    setEditingId(m.id);
    setInitialForm({
      title: m.title,
      slug: m.slug,
      description: m.description ?? "",
      poster_url: m.poster_url ?? "",
      backdrop_url: m.backdrop_url ?? "",
      year: m.year ? String(m.year) : "",
      rating: m.rating != null ? String(m.rating) : "",
      runtime_minutes: m.runtime_minutes ? String(m.runtime_minutes) : "",
      genres: (m.genres ?? []).join(", "),
      languages: (m.languages ?? []).join(", "),
      country: m.country ?? "",
      trailer_url: m.trailer_url ?? "",
      type: m.type,
      featured: m.featured,
      trending: m.trending,
      published: m.published,
      download_enabled: m.download_enabled,
      sources: ms.length
        ? ms.map((s, i) => ({
            key: s.id,
            label: s.label,
            quality: s.quality ?? "",
            language: s.language,
            url: s.url,
            subtitle_url: s.subtitle_url ?? "",
            subtitle_label: s.subtitle_label ?? "",
            is_default: s.is_default,
            sort: s.sort ?? i + 1,
          }))
        : emptyForm().sources,
    });
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  async function deleteMovie(m: Movie) {
    if (!confirm(`Delete “${m.title}”? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/admin/movies?id=${encodeURIComponent(m.id)}`, { method: "DELETE" });
      if (res.ok) {
        setMovies((prev) => prev.filter((x) => x.id !== m.id));
        setNotice("Movie deleted.");
        setTimeout(() => setNotice(""), 2000);
      } else setError("Could not delete the movie.");
    } catch {
      setError("Network error while deleting.");
    }
  }

  async function handleSaved(message: string) {
    setFormOpen(false);
    setNotice(message);
    await loadMovies();
    setTimeout(() => setNotice(""), 2500);
  }

  return (
    <div className="min-h-screen bg-ink-950 text-white">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-950/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/">
            <Logo compact />
          </Link>
          <div className="min-w-0">
            <p className="font-display text-base font-bold leading-none">Admin Panel</p>
            <p className="mt-1 line-clamp-1 text-[11px] text-white/40">{email}</p>
          </div>
          <nav className="ml-auto flex items-center gap-1 rounded-full border border-white/10 bg-white/5 p-1">
            <button
              onClick={() => {
                setTab("movies");
                setFormOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                tab === "movies" ? "bg-fox-500 text-ink-950" : "text-white/65 hover:text-white"
              }`}
            >
              <Film className="h-3.5 w-3.5" /> Movies
            </button>
            <button
              onClick={() => {
                setTab("storage");
                setFormOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                tab === "storage" ? "bg-fox-500 text-ink-950" : "text-white/65 hover:text-white"
              }`}
            >
              <Database className="h-3.5 w-3.5" /> Storage
            </button>
          </nav>
          <Link
            href="/"
            className="hidden h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-bold text-white/70 transition hover:text-white sm:inline-flex"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Site
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        {notice && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-fox-500/30 bg-fox-500/10 px-4 py-3 text-sm font-semibold text-fox-300">
            <Check className="h-4 w-4" /> {notice}
          </div>
        )}
        {error && (
          <div className="mb-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">{error}</div>
        )}

        {tab === "movies" && !formOpen && (
          <>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Catalog</p>
                <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Movies</h1>
                <p className="mt-1 text-sm text-white/45">{movies.length} titles in the library</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={loadMovies}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 text-xs font-bold text-white/75 transition hover:bg-white/10"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
                </button>
                <button
                  onClick={openNew}
                  className="fox-gradient inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-extrabold text-ink-950 transition hover:brightness-110"
                >
                  <Plus className="h-4 w-4" /> Add movie
                </button>
              </div>
            </div>

            {loading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton h-20 rounded-2xl" />
                ))}
              </div>
            ) : movies.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/10 py-20 text-center">
                <Film className="mx-auto h-8 w-8 text-white/25" />
                <p className="mt-3 font-display text-lg font-bold text-white/80">No movies yet</p>
                <p className="mt-1 text-sm text-white/40">Add your first film or import one from Internet Archive.</p>
                <button
                  onClick={openNew}
                  className="fox-gradient mt-4 inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-extrabold text-ink-950"
                >
                  <Plus className="h-4 w-4" /> Add movie
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {movies.map((m) => {
                  const count = sources.filter((s) => s.movie_id === m.id).length;
                  return (
                    <div key={m.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-ink-850/70 p-2.5 pr-3">
                      <div className="relative h-[70px] w-[50px] shrink-0 overflow-hidden rounded-xl bg-ink-700">
                        {m.poster_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.poster_url} alt={m.title} className="h-full w-full object-cover" />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="line-clamp-1 font-semibold text-white/90">{m.title}</p>
                          {m.featured && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">Featured</span>}
                          {m.trending && <span className="rounded-full bg-fox-500/15 px-2 py-0.5 text-[10px] font-bold text-fox-300">Trending</span>}
                          {!m.published && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/50">Draft</span>}
                          {m.type === "short" && <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">Short</span>}
                        </div>
                        <p className="mt-1 line-clamp-1 text-xs text-white/40">
                          {[m.year, (m.genres ?? []).slice(0, 2).join(", "), `${count} source${count === 1 ? "" : "s"}`, `/movie/${m.slug}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <button
                        onClick={() => openEdit(m)}
                        className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-white/80 transition hover:bg-white/10"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteMovie(m)}
                        aria-label={`Delete ${m.title}`}
                        className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/50 transition hover:border-rose-400/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === "movies" && formOpen && (
          <MovieForm
            key={formKey}
            editingId={editingId}
            initialForm={initialForm}
            onCancel={() => setFormOpen(false)}
            onSaved={handleSaved}
          />
        )}

        {tab === "storage" && <StoragePanel />}
      </main>
    </div>
  );
}
