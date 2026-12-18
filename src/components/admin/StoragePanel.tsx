"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Database, Eye, EyeOff, ExternalLink, Loader2, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { Badge, Toast, useToast } from "@/components/admin/ui";
import { btnGhost, btnPrimary, cardCls, inputCls, labelCls } from "@/components/admin/shared";

type Status = {
  source: "panel" | "env" | "none";
  access_key_set: boolean;
  secret_key_set: boolean;
  access_key_masked: string;
  secret_key_masked: string;
  bucket: string;
  endpoint: string;
  gateway_url: string;
  region: string;
};

export default function StoragePanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [accessKey, setAccessKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [bucket, setBucket] = useState("movie-fox");
  const [endpoint, setEndpoint] = useState("https://s3.filebase.io");
  const [gateway, setGateway] = useState("https://bright-teal-earwig.myfilebase.com");
  const [region, setRegion] = useState("auto");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const { toast, show } = useToast();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/filebase", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as Status;
      setStatus(json);
      setBucket(json.bucket || "movie-fox");
      setEndpoint(json.endpoint || "https://s3.filebase.io");
      setGateway(json.gateway_url || "https://bright-teal-earwig.myfilebase.com");
      setRegion(json.region || "auto");
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function testConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/filebase/verify", { cache: "no-store" });
      const json = await res.json();
      setTestResult({ ok: Boolean(json.ok), text: json.message || json.error || "Check finished." });
    } catch {
      setTestResult({ ok: false, text: "Network error while checking Filebase." });
    }
    setTesting(false);
  }

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/filebase", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access_key: accessKey || undefined,
          secret_key: secretKey || undefined,
          bucket,
          endpoint,
          gateway_url: gateway,
          region,
        }),
      });
      const json = await res.json();
      if (!res.ok) show(json.error || "Could not save Filebase settings.", false);
      else {
        setAccessKey("");
        setSecretKey("");
        await load();
        show("Filebase settings saved.");
      }
    } catch {
      show("Network error while saving.", false);
    }
    setBusy(false);
  }

  async function useEnvKeys() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/filebase", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clear: true }),
      });
      if (res.ok) {
        await load();
        show("Panel keys removed. Server environment keys will be used.");
      } else show("Could not clear panel keys.", false);
    } catch {
      show("Network error.", false);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-5 pb-28">
      <Toast toast={toast} />
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Storage</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Filebase storage</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/50">
          MovieFox stores and streams media with Filebase (S3 compatible storage + IPFS gateway). Secret keys stay on the server and are never sent to the browser.
        </p>
      </div>

      <section className={`${cardCls} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <Database className="h-5 w-5 text-fox-400" /> Connection
          </h2>
          {status && (
            <Badge tone={status.access_key_set && status.secret_key_set ? "success" : "warn"}>
              {status.access_key_set && status.secret_key_set
                ? status.source === "panel"
                  ? "Connected · panel keys"
                  : "Connected · server env keys"
                : "Keys not set"}
            </Badge>
          )}
        </div>

        {status && (
          <div className="grid gap-2 rounded-2xl border border-white/[0.07] bg-black/20 p-4 text-xs text-white/55 sm:grid-cols-2">
            <p>
              <span className="text-white/35">Bucket:</span> <span className="font-semibold text-white/80">{status.bucket}</span>
            </p>
            <p>
              <span className="text-white/35">Gateway:</span> <span className="break-all font-semibold text-white/80">{status.gateway_url}</span>
            </p>
            <p>
              <span className="text-white/35">S3 endpoint:</span> <span className="break-all font-semibold text-white/80">{status.endpoint}</span>
            </p>
            <p>
              <span className="text-white/35">Access key:</span> <span className="font-mono text-white/80">{status.access_key_masked || "not set"}</span>
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Access key ID</label>
            <input
              value={accessKey}
              onChange={(e) => setAccessKey(e.target.value)}
              className={inputCls}
              placeholder={status?.access_key_set ? `${status.access_key_masked} — type to replace` : "Filebase access key"}
              autoComplete="off"
            />
          </div>
          <div>
            <label className={labelCls}>Secret access key</label>
            <div className="relative">
              <input
                type={showSecret ? "text" : "password"}
                value={secretKey}
                onChange={(e) => setSecretKey(e.target.value)}
                className={`${inputCls} pr-11`}
                placeholder={status?.secret_key_set ? "•••••••••••• saved — type to replace" : "Filebase secret key"}
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-label={showSecret ? "Hide secret" : "Show secret"}
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white"
              >
                {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className={labelCls}>Bucket name</label>
            <input value={bucket} onChange={(e) => setBucket(e.target.value)} className={inputCls} placeholder="movie-fox" />
          </div>
          <div>
            <label className={labelCls}>Region</label>
            <input value={region} onChange={(e) => setRegion(e.target.value)} className={inputCls} placeholder="auto" />
          </div>
          <div>
            <label className={labelCls}>S3 endpoint</label>
            <input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className={inputCls} placeholder="https://s3.filebase.io" />
          </div>
          <div>
            <label className={labelCls}>Dedicated gateway URL</label>
            <input value={gateway} onChange={(e) => setGateway(e.target.value)} className={inputCls} placeholder="https://your-gateway.myfilebase.com" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={testConnection} disabled={testing} className={btnGhost}>
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {testing ? "Testing…" : "Test connection"}
          </button>
          <button type="button" onClick={save} disabled={busy} className={btnPrimary}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save Filebase settings
          </button>
          {status?.source === "panel" && (
            <button type="button" onClick={useEnvKeys} disabled={busy} className={btnGhost}>
              Use server env keys only
            </button>
          )}
          {testResult && (
            <span className={`inline-flex items-center gap-1 text-xs font-semibold ${testResult.ok ? "text-fox-300" : "text-rose-300"}`}>
              {testResult.ok ? <Check className="h-3.5 w-3.5" /> : null}
              {testResult.text}
            </span>
          )}
        </div>
      </section>

      <section className={`${cardCls} space-y-3 p-5 text-sm leading-relaxed text-white/55`}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
          <ShieldCheck className="h-5 w-5 text-fox-400" /> Key safety
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-xs">
          <li>Keep <span className="font-mono text-white/75">FILEBASE_SECRET_KEY</span> in Vercel environment variables (Production only) or in this panel. Never put it in frontend code or public files.</li>
          <li>Browser uploads use short-lived presigned URLs signed on the server. The secret key never leaves the server.</li>
          <li>The bucket CORS rule allows <span className="font-mono">GET, PUT, POST, DELETE, HEAD</span> from any origin so the admin uploader and the player can reach the gateway.</li>
          <li>If a key leaks, open Filebase → Access Keys, create a new key, delete the old one, then update the value here or in Vercel and redeploy.</li>
        </ul>
        <a href="https://filebase.com" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-fox-300 hover:underline">
          Open Filebase dashboard <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </section>
    </div>
  );
}
