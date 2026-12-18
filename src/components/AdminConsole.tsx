"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Bell,
  Database,
  Film,
  Folder,
  Palette,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Tv,
} from "lucide-react";
import Logo from "@/components/Logo";
import MovieForm from "@/components/admin/MovieForm";
import SeriesPanel from "@/components/admin/SeriesPanel";
import FileManager from "@/components/admin/FileManager";
import StoragePanel from "@/components/admin/StoragePanel";
import IntegrationsPanel from "@/components/admin/IntegrationsPanel";
import SitePanel from "@/components/admin/SitePanel";
import AnnouncementsPanel from "@/components/admin/AnnouncementsPanel";
import HealthPanel from "@/components/admin/HealthPanel";
import { ConfirmDialog, Toast, useToast } from "@/components/admin/ui";
import { emptyForm, type FormState } from "@/components/admin/shared";
import type { Movie, MovieSource, SubtitleTrack } from "@/lib/types";

type Tab = "movies" | "series" | "files" | "announcements" | "site" | "storage" | "integrations" | "health";

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "movies", label: "Movies", icon: Film },
  { id: "series", label: "Series", icon: Tv },
  { id: "files", label: "File manager", icon: Folder },
  { id: "announcements", label: "Announcements", icon: Bell },
  { id: "site", label: "Branding & theme", icon: Palette },
  { id: "storage", label: "Storage", icon: Database },
  { id: "integrations", label: "Integrations", icon: Plug },
  { id: "health", label: "Health & TMDB", icon: Activity },
];

export default function AdminConsole({ email }: { email: string }) {
  const [tab, setTab] = useState<Tab>("movies");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [sources, setSources] = useState<MovieSource[]>([]);
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "published" | "draft" | "featured">("all");
  const { toast, show } = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [initialForm, setInitialForm] = useState<FormState>(emptyForm);
  const [formKey, setFormKey] = useState(0);
  const [toDelete, setToDelete] = useState<Movie | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Keep the active tab in the URL hash so a reload stays on the same section.
  useEffect(() => {
    const fromHash = window.location.hash.replace("#", "") as Tab;
    if (TABS.some((t) => t.id === fromHash)) setTab(fromHash);
    const onHash = () => {
      const h = window.location.hash.replace("#", "") as Tab;
      if (TABS.some((t) => t.id === h)) setTab(h);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const goTab = useCallback((next: Tab) => {
    setTab(next);
    setFormOpen(false);
    if (typeof window !== "undefined") history.replaceState(null, "", `#${next}`);
  }, []);

  const loadMovies = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/movies", { cache: "no-store" });
      if (!res.ok) throw new Error("load failed");
      const json = await res.json();
      setMovies(json.movies ?? []);
      setSources(json.sources ?? []);
      setSubtitles(json.subtitles ?? []);
    } catch {
      setError("Could not load movies. Refresh the page or log in again.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadMovies();
  }, [loadMovies]);

  function openNew() {
    setEditingId(null);
    setInitialForm(emptyForm());
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openEdit(m: Movie) {
    const ms = sources.filter((s) => s.movie_id === m.id);
    const subs = subtitles.filter((s) => s.movie_id === m.id);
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
      director: m.director ?? "",
      tmdb_id: m.tmdb_id ? String(m.tmdb_id) : "",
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
            storage: s.storage === "filebase" ? "filebase" : "link",
            file_key: s.file_key ?? "",
            cid: s.cid ?? "",
            mime_type: s.mime_type ?? "",
            size_bytes: s.size_bytes ?? null,
            is_default: s.is_default,
            sort: s.sort ?? i + 1,
          }))
        : emptyForm().sources,
      subtitles: subs.map((s, i) => ({
        key: s.id,
        label: s.label,
        language: s.language,
        url: s.url,
        file_key: s.file_key ?? "",
        cid: s.cid ?? "",
        is_default: s.is_default,
        sort: s.sort ?? i + 1,
      })),
    });
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  async function doDeleteMovie() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/movies?id=${encodeURIComponent(toDelete.id)}`, { method: "DELETE" });
      if (res.ok) {
        setMovies((prev) => prev.filter((x) => x.id !== toDelete.id));
        show("Movie deleted.");
      } else show("Could not delete the movie.", false);
    } catch {
      show("Network error while deleting.", false);
    }
    setDeleting(false);
    setToDelete(null);
  }

  async function handleSaved(message: string) {
    setFormOpen(false);
    show(message);
    await loadMovies();
  }

  const filteredMovies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return movies.filter((m) => {
      if (filter === "published" && !m.published) return false;
      if (filter === "draft" && m.published) return false;
      if (filter === "featured" && !m.featured) return false;
      if (q && !`${m.title} ${m.slug} ${(m.genres ?? []).join(" ")}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [movies, query, filter]);

  return (
    <div className="min-h-screen bg-ink-950/60 text-white">
      <div className="flex min-h-screen">
        {/* Sidebar (desktop) */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-white/[0.06] bg-ink-950/80 p-4 backdrop-blur-2xl lg:flex">
          <Link href="/" className="px-1 py-1">
            <Logo compact />
          </Link>
          <p className="mt-1 px-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Admin panel</p>

          <nav className="mt-6 space-y-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id && !(t.id === "movies" && formOpen);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => goTab(t.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-bold transition ${
                    active ? "bg-fox-500/15 text-fox-300 ring-1 ring-fox-500/30" : "text-white/55 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto space-y-2">
            <p className="truncate px-1 text-[11px] text-white/35">{email}</p>
            <Link
              href="/"
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 text-xs font-bold text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> View site
            </Link>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {/* Top bar */}
          <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink-950/85 backdrop-blur-2xl">
            <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
              <Link href="/" className="lg:hidden">
                <Logo compact />
              </Link>
              <div className="hidden min-w-0 sm:block lg:block">
                <p className="font-display text-base font-bold leading-none">Admin Panel</p>
                <p className="mt-1 hidden truncate text-[11px] text-white/40 sm:block">{email}</p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => goTab("files")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-bold text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  <Folder className="h-3.5 w-3.5" /> Files
                </button>
                <Link
                  href="/"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-bold text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Site
                </Link>
              </div>
            </div>
            {/* Mobile nav */}
            <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = tab === t.id && !(t.id === "movies" && formOpen);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => goTab(t.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                      active ? "bg-fox-500 text-ink-950" : "bg-white/[0.05] text-white/60 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {t.label}
                  </button>
                );
              })}
            </nav>
          </header>

          <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
            <Toast toast={toast} />
            {error && tab === "movies" && (
              <div className="mb-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">{error}</div>
            )}

            {tab === "movies" && !formOpen && (
              <>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Catalog</p>
                    <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Movies</h1>
                    <p className="mt-1 text-sm text-white/45">
                      {movies.length} title{movies.length === 1 ? "" : "s"} · upload to Filebase or attach direct links
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadMovies()}
                      className="inline-flex h-11 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 text-xs font-bold text-white/75 transition hover:bg-white/10"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
                    </button>
                    <button
                      type="button"
                      onClick={openNew}
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-fox-500 px-5 text-sm font-extrabold text-ink-950 transition hover:brightness-110"
                    >
                      <Plus className="h-4 w-4" /> Add movie
                    </button>
                  </div>
                </div>

                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <div className="relative min-w-52 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search movies, slugs, genres…"
                      className="h-10 w-full rounded-full border border-white/10 bg-white/[0.05] pl-9 pr-4 text-sm outline-none placeholder:text-white/30 focus:border-fox-500/60"
                    />
                  </div>
                  <div className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-0.5 text-[11px] font-bold">
                    {(["all", "published", "draft", "featured"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFilter(f)}
                        className={`rounded-full px-3 py-1.5 capitalize transition ${filter === f ? "bg-fox-500 text-ink-950" : "text-white/55 hover:text-white"}`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                {loading ? (
                  <div className="space-y-2">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="skeleton h-20 rounded-2xl" />
                    ))}
                  </div>
                ) : filteredMovies.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-white/10 py-20 text-center">
                    <Film className="mx-auto h-8 w-8 text-white/25" />
                    <p className="mt-3 font-display text-lg font-bold text-white/80">{movies.length === 0 ? "No movies yet" : "No movies match your search"}</p>
                    <p className="mt-1 text-sm text-white/40">
                      {movies.length === 0 ? "Add your first film, or upload a video to Filebase from the movie form." : "Try another word or clear the filter."}
                    </p>
                    {movies.length === 0 && (
                      <button type="button" onClick={openNew} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-fox-500 px-5 text-sm font-extrabold text-ink-950">
                        <Plus className="h-4 w-4" /> Add movie
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredMovies.map((m) => {
                      const count = sources.filter((s) => s.movie_id === m.id).length;
                      return (
                        <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.06] bg-ink-850/70 p-2.5 pr-3">
                          <div className="relative h-[70px] w-[50px] shrink-0 overflow-hidden rounded-xl bg-ink-700">
                            {m.poster_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={m.poster_url} alt={m.title} className="h-full w-full object-cover" />
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1 basis-44">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="line-clamp-1 font-semibold text-white/90">{m.title}</p>
                              {m.featured && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">Featured</span>}
                              {m.trending && <span className="rounded-full bg-fox-500/15 px-2 py-0.5 text-[10px] font-bold text-fox-300">Trending</span>}
                              {!m.published && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/50">Draft</span>}
                              {m.type === "short" && <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">Short</span>}
                            </div>
                            <p className="mt-1 line-clamp-1 text-xs text-white/40">
                              {[m.year, (m.genres ?? []).slice(0, 2).join(", "), `${count} source${count === 1 ? "" : "s"}`, `/movie/${m.slug}`].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-white/80 transition hover:bg-white/10"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setToDelete(m)}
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
              <MovieForm key={formKey} editingId={editingId} initialForm={initialForm} onCancel={() => setFormOpen(false)} onSaved={handleSaved} />
            )}

            {tab === "series" && <SeriesPanel />}
            {tab === "files" && <FileManager />}
            {tab === "announcements" && <AnnouncementsPanel />}
            {tab === "site" && <SitePanel />}
            {tab === "storage" && <StoragePanel />}
            {tab === "integrations" && <IntegrationsPanel />}
            {tab === "health" && <HealthPanel />}
          </div>
        </div>
      </div>


      <ConfirmDialog
        open={Boolean(toDelete)}
        title={`Delete “${toDelete?.title ?? ""}”?`}
        message="The movie, its tracks and subtitles are removed from the catalog. Files already stored in Filebase are not deleted. This cannot be undone."
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={() => void doDeleteMovie()}
      />
    </div>
  );
}
