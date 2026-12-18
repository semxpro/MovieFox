"use client";

import { useCallback, useEffect, useState } from "react";
import { Database, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { inputCls, labelCls } from "@/components/admin/shared";

type Provider = {
  id: string;
  name: string;
  type: string;
  base_url: string;
  api_key: string;
  api_secret: string;
  api_key_set?: boolean;
  api_secret_set?: boolean;
};

export default function StoragePanel() {
  const [loaded, setLoaded] = useState(false);
  const [iaKey, setIaKey] = useState("");
  const [iaSecret, setIaSecret] = useState("");
  const [iaCollection, setIaCollection] = useState("opensource_movies");
  const [iaStatus, setIaStatus] = useState<{ access_set: boolean; secret_set: boolean; source: string }>({
    access_set: false,
    secret_set: false,
    source: "none",
  });
  const [providers, setProviders] = useState<Provider[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function testKeys() {
    setTesting(true);
    setTestMsg(null);
    try {
      const res = await fetch("/api/admin/storage/verify", { cache: "no-store" });
      const json = await res.json();
      if (json.ok) setTestMsg({ ok: true, text: json.message || "Keys are valid." });
      else setTestMsg({ ok: false, text: json.error || "Keys check failed." });
    } catch {
      setTestMsg({ ok: false, text: "Network error while checking keys." });
    }
    setTesting(false);
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setIaStatus({ access_set: json.ia_access_key_set, secret_set: json.ia_secret_key_set, source: json.ia_source });
      setIaCollection(json.ia_collection || "opensource_movies");
      setProviders(
        (json.extra_providers ?? []).map(
          (p: { id: string; name: string; type: string; base_url: string; api_key_set: boolean; api_secret_set: boolean }) => ({
            id: p.id,
            name: p.name,
            type: p.type,
            base_url: p.base_url,
            api_key: "",
            api_secret: "",
            api_key_set: p.api_key_set,
            api_secret_set: p.api_secret_set,
          })
        )
      );
      setLoaded(true);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveStorage() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ia_access_key: iaKey || undefined,
          ia_secret_key: iaSecret || undefined,
          ia_collection: iaCollection,
          extra_providers: providers.map((p) => ({
            id: p.id,
            name: p.name,
            type: p.type,
            base_url: p.base_url,
            api_key: p.api_key || undefined,
            api_secret: p.api_secret || undefined,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg(json.error || "Could not save storage settings.");
      else {
        setMsg("Storage settings saved.");
        setIaKey("");
        setIaSecret("");
        await load();
        setTimeout(() => setMsg(""), 2500);
      }
    } catch {
      setMsg("Network error while saving.");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-4 pb-16">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Storage</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Storage providers</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/50">
          Movie files are stored outside MovieFox. Internet Archive is the default provider. Keys are kept on the server
          and never shown again after saving.
        </p>
      </div>

      <section className="glass space-y-4 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <Database className="h-5 w-5 text-fox-400" /> Internet Archive (S3 API)
          </h2>
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
              iaStatus.access_set && iaStatus.secret_set ? "bg-fox-500/15 text-fox-300" : "bg-amber-400/15 text-amber-300"
            }`}
          >
            {iaStatus.access_set && iaStatus.secret_set
              ? iaStatus.source === "panel"
                ? "Connected (panel keys)"
                : "Connected (server keys)"
              : "Keys not set"}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>S3 access key</label>
            <input
              type="password"
              value={iaKey}
              onChange={(e) => setIaKey(e.target.value)}
              className={inputCls}
              placeholder={iaStatus.access_set ? "•••••••• saved — type to replace" : "Paste access key"}
              autoComplete="off"
            />
          </div>
          <div>
            <label className={labelCls}>S3 secret key</label>
            <input
              type="password"
              value={iaSecret}
              onChange={(e) => setIaSecret(e.target.value)}
              className={inputCls}
              placeholder={iaStatus.secret_set ? "•••••••• saved — type to replace" : "Paste secret key"}
              autoComplete="off"
            />
          </div>
          <div>
            <label className={labelCls}>Default collection</label>
            <input value={iaCollection} onChange={(e) => setIaCollection(e.target.value)} className={inputCls} placeholder="opensource_movies" />
          </div>
        </div>
        <p className="text-xs leading-relaxed text-white/40">
          Create S3 keys at archive.org → Account → Settings → “S3-like API keys”. Uploaded items are created in the
          collection above. Only upload content you own or that is public domain.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={testKeys}
            disabled={testing}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-4 text-xs font-bold text-white/80 transition hover:bg-white/10 disabled:opacity-60"
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {testing ? "Testing…" : "Test keys"}
          </button>
          {testMsg && (
            <p className={`text-xs font-semibold ${testMsg.ok ? "text-fox-300" : "text-rose-400"}`}>{testMsg.text}</p>
          )}
        </div>
      </section>

      <section className="glass space-y-3 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Other storage providers</h2>
            <p className="text-xs text-white/45">Keep credentials for S3-compatible or custom video hosts here.</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setProviders((p) => [...p, { id: `prov_${Date.now()}`, name: "", type: "s3", base_url: "", api_key: "", api_secret: "" }])
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-bold text-white/75 hover:bg-white/10"
          >
            <Plus className="h-3.5 w-3.5" /> Add provider
          </button>
        </div>

        {loaded && providers.length === 0 && (
          <p className="rounded-2xl border border-dashed border-white/10 py-8 text-center text-xs text-white/35">
            No extra providers yet.
          </p>
        )}

        {providers.map((p, i) => (
          <div key={p.id} className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/40">Provider {i + 1}</span>
              <button
                type="button"
                onClick={() => setProviders((prev) => prev.filter((x) => x.id !== p.id))}
                aria-label="Remove provider"
                className="text-white/40 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Name</label>
                <input
                  value={p.name}
                  onChange={(e) => setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))}
                  className={inputCls}
                  placeholder="My S3 bucket"
                />
              </div>
              <div>
                <label className={labelCls}>Type</label>
                <select
                  value={p.type}
                  onChange={(e) => setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, type: e.target.value } : x)))}
                  className={inputCls}
                >
                  <option value="s3">S3 compatible</option>
                  <option value="archive">Internet Archive</option>
                  <option value="direct">Direct link / CDN</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Base URL / endpoint</label>
                <input
                  value={p.base_url}
                  onChange={(e) => setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, base_url: e.target.value } : x)))}
                  className={inputCls}
                  placeholder="https://s3.example.com/bucket"
                />
              </div>
              <div>
                <label className={labelCls}>API key / access key</label>
                <input
                  type="password"
                  value={p.api_key}
                  onChange={(e) => setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, api_key: e.target.value } : x)))}
                  className={inputCls}
                  placeholder={p.api_key_set ? "•••••••• saved — type to replace" : "API key"}
                  autoComplete="off"
                />
              </div>
              <div>
                <label className={labelCls}>API secret</label>
                <input
                  type="password"
                  value={p.api_secret}
                  onChange={(e) => setProviders((prev) => prev.map((x) => (x.id === p.id ? { ...x, api_secret: e.target.value } : x)))}
                  className={inputCls}
                  placeholder={p.api_secret_set ? "•••••••• saved — type to replace" : "API secret"}
                  autoComplete="off"
                />
              </div>
            </div>
          </div>
        ))}
      </section>

      {msg && <p className="rounded-2xl border border-fox-500/30 bg-fox-500/10 px-4 py-3 text-sm font-semibold text-fox-300">{msg}</p>}

      <button
        onClick={saveStorage}
        disabled={busy}
        className="fox-gradient inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Save storage settings
      </button>
    </div>
  );
}
