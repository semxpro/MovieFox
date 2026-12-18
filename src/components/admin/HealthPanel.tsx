"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, CalendarPlus, CheckCircle2, Clock, Loader2, RefreshCw, Save, Trash2, Zap } from "lucide-react";
import { Toast, useToast } from "@/components/admin/ui";
import { btnPrimary, cardCls, inputCls, labelCls } from "@/components/admin/shared";

type HealthRow = { id: string; kind: string; title: string; label: string; url: string; status: "ok" | "slow" | "dead"; ms: number; http: number };
type HealthData = { checked_at: string; total: number; dead: number; slow: number; ok: number; results: HealthRow[] };
type Release = { id: string; title: string; release_date: string; media_type: string };

export default function HealthPanel() {
  const { toast, show } = useToast();
  const [data, setData] = useState<HealthData | null>(null);
  const [scanning, setScanning] = useState(false);

  // TMDB settings
  const [tmdb, setTmdb] = useState<{ api_key_set: boolean; read_token_set: boolean; api_key_masked: string; read_token_masked: string; base_url: string; image_base_url: string; language: string; region: string; source: string } | null>(null);
  const [form, setForm] = useState({ apiKey: "", readToken: "", language: "", region: "" });
  const [tmdbBusy, setTmdbBusy] = useState(false);
  const [testMsg, setTestMsg] = useState("");

  // Releases
  const [releases, setReleases] = useState<Release[]>([]);
  const [rel, setRel] = useState({ title: "", release_date: "", media_type: "movie", poster_url: "", synopsis: "" });

  const loadTmdb = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/tmdb", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setTmdb(json.config);
        setForm((f) => ({ ...f, language: json.config.language || "", region: json.config.region || "" }));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadTmdb();
  }, [loadTmdb]);

  async function scan() {
    setScanning(true);
    try {
      const res = await fetch("/api/admin/health", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) show(json.error || "Scan failed.", false);
      else setData(json as HealthData);
    } catch {
      show("Network error while scanning.", false);
    }
    setScanning(false);
  }

  async function saveTmdb(e: React.FormEvent) {
    e.preventDefault();
    setTmdbBusy(true);
    setTestMsg("");
    try {
      const res = await fetch("/api/admin/tmdb", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.apiKey.trim() ? { TMDB_API_KEY: form.apiKey.trim() } : {}),
          ...(form.readToken.trim() ? { TMDB_READ_ACCESS_TOKEN: form.readToken.trim() } : {}),
          ...(form.language.trim() ? { TMDB_LANGUAGE: form.language.trim() } : {}),
          ...(form.region.trim() ? { TMDB_DEFAULT_REGION: form.region.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) show(json.error || "Could not save TMDB settings.", false);
      else {
        show("TMDB settings saved.");
        setForm((f) => ({ ...f, apiKey: "", readToken: "" }));
        await loadTmdb();
      }
    } catch {
      show("Network error.", false);
    }
    setTmdbBusy(false);
  }

  async function testTmdb() {
    setTestMsg("Testing…");
    try {
      const res = await fetch("/api/admin/tmdb", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test" }) });
      const json = await res.json();
      setTestMsg(res.ok && json.ok ? `TMDB works. Sample result: ${json.sample}` : json.error || "TMDB test failed.");
    } catch {
      setTestMsg("TMDB test failed.");
    }
  }

  async function addRelease(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/releases", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rel) });
      const json = await res.json();
      if (!res.ok) show(json.error || "Could not add the release.", false);
      else {
        setReleases((p) => [...p, json.release as Release]);
        setRel({ title: "", release_date: "", media_type: "movie", poster_url: "", synopsis: "" });
        show("Release added to the calendar.");
      }
    } catch {
      show("Network error.", false);
    }
  }

  async function removeRelease(id: string) {
    await fetch(`/api/admin/releases?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => undefined);
    setReleases((p) => p.filter((r) => r.id !== id));
  }

  return (
    <div className="space-y-5 pb-16">
      <Toast toast={toast} />
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Diagnostics</p>
        <h1 className="mt-1 inline-flex items-center gap-2 font-display text-3xl font-extrabold tracking-tight">
          <Activity className="h-7 w-7 text-fox-400" /> Health &amp; TMDB
        </h1>
        <p className="mt-1 text-sm text-white/45">Check every stream link (dead or slow), configure TMDB and manage release calendar events.</p>
      </div>

      {/* Storage health scanner */}
      <section className={`${cardCls} space-y-3 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Storage health scanner</h2>
            <p className="text-xs text-white/45">Checks each source URL on the gateway. Dead = error/timeout, slow = more than 4.5 seconds.</p>
          </div>
          <button type="button" onClick={() => void scan()} disabled={scanning} className={`${btnPrimary} h-10 px-4 text-xs`}>
            {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} {scanning ? "Scanning…" : "Run scan"}
          </button>
        </div>
        {data && (
          <>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="rounded-full bg-fox-500/15 px-3 py-1 text-fox-300">OK {data.ok}</span>
              <span className="rounded-full bg-amber-400/15 px-3 py-1 text-amber-300">Slow {data.slow}</span>
              <span className="rounded-full bg-rose-500/15 px-3 py-1 text-rose-300">Dead {data.dead}</span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-white/60">{data.total} links</span>
            </div>
            {data.results.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-white/35">No sources to check yet.</p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {data.results.map((r) => (
                  <div key={r.id} className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                    {r.status === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-fox-400" /> : r.status === "slow" ? <Clock className="h-4 w-4 shrink-0 text-amber-300" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />}
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-xs font-bold text-white/85">{r.title}</p>
                      <p className="line-clamp-1 text-[10px] text-white/40">{r.kind} · {r.label} · HTTP {r.http || "—"}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${r.status === "ok" ? "bg-fox-500/15 text-fox-300" : r.status === "slow" ? "bg-amber-400/15 text-amber-300" : "bg-rose-500/15 text-rose-300"}`}>
                      {r.status.toUpperCase()} · {(r.ms / 1000).toFixed(1)}s
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {/* TMDB config */}
      <section className={`${cardCls} space-y-3 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">TMDB configuration</h2>
            <p className="text-xs text-white/45">Used for auto-fill and post-upload analysis. Keys are stored server-side (app_settings) and never sent to the browser.</p>
          </div>
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/55">source: {tmdb?.source ?? "…"}</span>
        </div>
        {tmdb && (
          <p className="text-[11px] text-white/45">
            API key: {tmdb.api_key_set ? tmdb.api_key_masked : "not set"} · Read token: {tmdb.read_token_set ? tmdb.read_token_masked : "not set"} · {tmdb.base_url}
          </p>
        )}
        <form onSubmit={saveTmdb} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>TMDB_API_KEY</label>
            <input type="password" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} placeholder="Leave empty to keep current key" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>TMDB_READ_ACCESS_TOKEN</label>
            <input type="password" autoComplete="off" value={form.readToken} onChange={(e) => setForm({ ...form, readToken: e.target.value })} placeholder="Leave empty to keep current token" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>TMDB_LANGUAGE</label>
            <input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} placeholder="en-US or bn-BD" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>TMDB_DEFAULT_REGION</label>
            <input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} placeholder="BD or US" className={inputCls} />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" disabled={tmdbBusy} className={`${btnPrimary} h-10 px-4 text-xs`}>
              {tmdbBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save TMDB settings
            </button>
            <button type="button" onClick={() => void testTmdb()} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-bold text-white/80 hover:bg-white/10">
              <Zap className="h-3.5 w-3.5" /> Test connection
            </button>
            {testMsg && <span className="self-center text-[11px] font-semibold text-fox-300">{testMsg}</span>}
          </div>
        </form>
      </section>

      {/* Release calendar */}
      <section className={`${cardCls} space-y-3 p-5`}>
        <div>
          <h2 className="inline-flex items-center gap-1.5 font-display text-lg font-bold">
            <CalendarPlus className="h-4.5 w-4.5 text-fox-400" /> Release calendar
          </h2>
          <p className="text-xs text-white/45">Upcoming movies and episodes appear on the public calendar with countdowns and reminders.</p>
        </div>
        <form onSubmit={addRelease} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Title *</label>
            <input value={rel.title} onChange={(e) => setRel({ ...rel, title: e.target.value })} className={inputCls} placeholder="Upcoming title" />
          </div>
          <div>
            <label className={labelCls}>Release date &amp; time *</label>
            <input type="datetime-local" value={rel.release_date} onChange={(e) => setRel({ ...rel, release_date: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Type</label>
            <select value={rel.media_type} onChange={(e) => setRel({ ...rel, media_type: e.target.value })} className={inputCls}>
              <option value="movie">Movie</option>
              <option value="series">Series</option>
              <option value="episode">Episode</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Poster URL</label>
            <input value={rel.poster_url} onChange={(e) => setRel({ ...rel, poster_url: e.target.value })} className={inputCls} placeholder="https://…" />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Synopsis</label>
            <input value={rel.synopsis} onChange={(e) => setRel({ ...rel, synopsis: e.target.value })} className={inputCls} placeholder="Short note" />
          </div>
          <div>
            <button type="submit" className={`${btnPrimary} h-10 px-4 text-xs`}>
              <CalendarPlus className="h-3.5 w-3.5" /> Add release
            </button>
          </div>
        </form>
        {releases.length > 0 && (
          <div className="space-y-2">
            {releases.map((r) => (
              <div key={r.id} className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-white/85">{r.title}</span>
                  <span className="block text-[10px] text-white/40">{r.media_type} · {new Date(r.release_date).toLocaleString()}</span>
                </span>
                <button type="button" onClick={() => void removeRelease(r.id)} aria-label="Delete release" className="text-white/40 hover:text-rose-300">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
