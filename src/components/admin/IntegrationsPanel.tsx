"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Plus, Plug, Save, Trash2, Zap } from "lucide-react";
import { Badge, Toast, Toggle, useToast } from "@/components/admin/ui";
import { btnGhost, btnPrimary, cardCls, inputCls, labelCls } from "@/components/admin/shared";

type Integration = {
  id: string;
  name: string;
  type: string;
  base_url: string;
  webhook_url: string;
  enabled: boolean;
  api_key: string;
  api_secret: string;
  api_key_set?: boolean;
  api_secret_set?: boolean;
  api_key_masked?: string;
};

export default function IntegrationsPanel() {
  const [items, setItems] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testingId, setTestingId] = useState("");
  const [results, setResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const { toast, show } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/integrations", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setItems(
          (json.integrations ?? []).map((p: Integration) => ({
            ...p,
            api_key: "",
            api_secret: "",
          }))
        );
      }
    } catch {
      // ignore
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function update(id: string, patch: Partial<Integration>) {
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function add() {
    setItems((prev) => [
      ...prev,
      { id: `int_${Date.now()}`, name: "", type: "api", base_url: "", webhook_url: "", enabled: true, api_key: "", api_secret: "" },
    ]);
  }

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ integrations: items }),
      });
      const json = await res.json();
      if (!res.ok) show(json.error || "Could not save integrations.", false);
      else {
        await load();
        show("Integrations saved.");
      }
    } catch {
      show("Network error while saving.", false);
    }
    setBusy(false);
  }

  async function test(p: Integration) {
    setTestingId(p.id);
    setResults((r) => ({ ...r, [p.id]: { ok: true, message: "Testing…" } }));
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, base_url: p.base_url, webhook_url: p.webhook_url, api_key: p.api_key || undefined }),
      });
      const json = await res.json();
      setResults((r) => ({ ...r, [p.id]: { ok: Boolean(json.ok), message: json.message || "Test finished." } }));
    } catch {
      setResults((r) => ({ ...r, [p.id]: { ok: false, message: "Network error during test." } }));
    }
    setTestingId("");
  }

  return (
    <div className="space-y-5 pb-28">
      <Toast toast={toast} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Settings</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Integrations</h1>
          <p className="mt-1 max-w-2xl text-sm text-white/50">
            Manage extra third-party APIs such as analytics, email, notifications or webhooks. Secrets are stored on the server and shown masked.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={add} className={btnGhost}>
            <Plus className="h-3.5 w-3.5" /> Add API
          </button>
          <button type="button" onClick={save} disabled={busy} className={btnPrimary}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
          </button>
        </div>
      </div>

      {loading ? (
        <div className="skeleton h-28 rounded-3xl" />
      ) : items.length === 0 ? (
        <div className={`${cardCls} py-16 text-center`}>
          <Plug className="mx-auto h-8 w-8 text-white/25" />
          <p className="mt-3 font-display text-lg font-bold text-white/80">No integrations yet</p>
          <p className="mt-1 text-sm text-white/40">Add an API key, base URL or webhook to connect another service.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((p, i) => (
            <section key={p.id} className={`${cardCls} space-y-4 p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white/40">Integration {i + 1}</span>
                  <Badge tone={p.enabled ? "success" : "neutral"}>{p.enabled ? "Enabled" : "Disabled"}</Badge>
                </div>
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((x) => x.id !== p.id))}
                  aria-label="Remove integration"
                  className="grid h-8 w-8 place-items-center rounded-lg text-white/40 hover:bg-white/10 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Name</label>
                  <input value={p.name} onChange={(e) => update(p.id, { name: e.target.value })} className={inputCls} placeholder="Email service" />
                </div>
                <div>
                  <label className={labelCls}>Type</label>
                  <select value={p.type} onChange={(e) => update(p.id, { type: e.target.value })} className={inputCls}>
                    <option value="api">REST API</option>
                    <option value="analytics">Analytics</option>
                    <option value="email">Email</option>
                    <option value="webhook">Webhook</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Base URL</label>
                  <input value={p.base_url} onChange={(e) => update(p.id, { base_url: e.target.value })} className={inputCls} placeholder="https://api.example.com" />
                </div>
                <div>
                  <label className={labelCls}>Webhook URL</label>
                  <input value={p.webhook_url} onChange={(e) => update(p.id, { webhook_url: e.target.value })} className={inputCls} placeholder="https://hooks.example.com/…" />
                </div>
                <div>
                  <label className={labelCls}>API key</label>
                  <input
                    type="password"
                    value={p.api_key}
                    onChange={(e) => update(p.id, { api_key: e.target.value })}
                    className={inputCls}
                    placeholder={p.api_key_set ? `${p.api_key_masked || "••••••••"} — type to replace` : "API key"}
                    autoComplete="off"
                  />
                </div>
                <div>
                  <label className={labelCls}>API secret</label>
                  <input
                    type="password"
                    value={p.api_secret}
                    onChange={(e) => update(p.id, { api_secret: e.target.value })}
                    className={inputCls}
                    placeholder={p.api_secret_set ? "•••••••• saved — type to replace" : "API secret"}
                    autoComplete="off"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Toggle checked={p.enabled} onChange={(v) => update(p.id, { enabled: v })} label="Enabled" hint="Disabled integrations stay saved but are not used by the site." />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => void test(p)} disabled={testingId === p.id} className={btnGhost}>
                  {testingId === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />} Test connection
                </button>
                {results[p.id] && (
                  <span className={`inline-flex items-center gap-1 text-xs font-semibold ${results[p.id].ok ? "text-fox-300" : "text-rose-300"}`}>
                    {results[p.id].ok ? <Check className="h-3.5 w-3.5" /> : null}
                    {results[p.id].message}
                  </span>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
      <p className="text-xs text-white/35">Tip: save the integration once before you press “Test connection” so the server can read the stored keys.</p>
    </div>
  );
}
