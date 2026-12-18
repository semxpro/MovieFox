"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CloudUpload, Copy, Folder, FolderOpen, RefreshCw, Trash2 } from "lucide-react";
import { Badge, ConfirmDialog, Toast, useToast } from "@/components/admin/ui";
import { btnGhost, btnPrimary, cardCls } from "@/components/admin/shared";
import { enqueueUpload, fmtBytes, useUploadJobs } from "@/lib/upload-manager";

type ListedFile = {
  key: string;
  name: string;
  size: number;
  lastModified: string;
  etag: string;
  cid: string | null;
  url: string;
};
type ListedFolder = { prefix: string; name: string };

export default function FileManager() {
  const [prefix, setPrefix] = useState("");
  const [folders, setFolders] = useState<ListedFolder[]>([]);
  const [files, setFiles] = useState<ListedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [confirm, setConfirm] = useState<{ type: "file" | "folder"; key: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast, show } = useToast();
  const jobs = useUploadJobs();
  const doneCount = useRef(0);

  const load = useCallback(async (p: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/filebase/files?prefix=${encodeURIComponent(p)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not load files.");
        setFolders([]);
        setFiles([]);
      } else {
        setFolders(json.folders ?? []);
        setFiles(json.files ?? []);
      }
    } catch {
      setError("Network error while loading files.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load(prefix);
  }, [load, prefix]);

  // Refresh the listing when a file-manager upload finishes.
  useEffect(() => {
    const done = jobs.filter((j) => j.target === "file" && j.status === "done").length;
    if (done > doneCount.current) {
      doneCount.current = done;
      void load(prefix);
    }
  }, [jobs, prefix, load]);

  const crumbs = useMemo(() => {
    const parts = prefix.replace(/\/$/, "").split("/").filter(Boolean);
    return parts.map((name, i) => ({ name, prefix: `${parts.slice(0, i + 1).join("/")}/` }));
  }, [prefix]);

  function uploadFiles(list: FileList | null) {
    if (!list || !list.length) return;
    const folder = prefix.replace(/\/$/, "") || "uploads";
    Array.from(list).forEach((file) => {
      enqueueUpload({ file, target: "file", targetLabel: `File · ${folder}`, folder, rowKey: "file-manager" });
    });
    show(`${list.length} file${list.length > 1 ? "s" : ""} added to the upload tray.`);
  }

  async function copy(url: string, key: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 1600);
    } catch {
      show("Clipboard is not available in this browser.", false);
    }
  }

  async function doDelete() {
    if (!confirm) return;
    setDeleting(true);
    try {
      const q = confirm.type === "file" ? `key=${encodeURIComponent(confirm.key)}` : `prefix=${encodeURIComponent(confirm.key)}`;
      const res = await fetch(`/api/admin/filebase/files?${q}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) show(json.error || "Delete failed.", false);
      else {
        show(confirm.type === "file" ? "File deleted." : `Folder deleted (${json.deleted} files).`);
        await load(prefix);
      }
    } catch {
      show("Network error while deleting.", false);
    }
    setDeleting(false);
    setConfirm(null);
  }

  return (
    <div className="space-y-5 pb-28">
      <Toast toast={toast} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-fox-400">Storage</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">File manager</h1>
          <p className="mt-1 text-sm text-white/45">Browse the Filebase bucket, upload files, copy gateway links and delete files or folders.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${btnPrimary} cursor-pointer`}>
            <CloudUpload className="h-3.5 w-3.5" /> Upload here
            <input
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                uploadFiles(e.target.files);
                e.currentTarget.value = "";
              }}
            />
          </label>
          <button type="button" onClick={() => void load(prefix)} className={btnGhost}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      <section className={`${cardCls} p-4 sm:p-5`}>
        <div className="mb-3 flex flex-wrap items-center gap-1 text-xs font-semibold text-white/55">
          <button type="button" onClick={() => setPrefix("")} className={`rounded-lg px-2 py-1 hover:bg-white/10 ${prefix === "" ? "bg-white/10 text-white" : ""}`}>
            Bucket root
          </button>
          {crumbs.map((c) => (
            <span key={c.prefix} className="inline-flex items-center gap-1">
              <span className="text-white/25">/</span>
              <button type="button" onClick={() => setPrefix(c.prefix)} className="rounded-lg px-2 py-1 hover:bg-white/10">
                {c.name}
              </button>
            </span>
          ))}
        </div>

        {error && <p className="mb-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">{error}</p>}

        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-12 rounded-xl" />
            ))}
          </div>
        ) : folders.length === 0 && files.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 py-14 text-center">
            <FolderOpen className="mx-auto h-7 w-7 text-white/25" />
            <p className="mt-3 text-sm font-semibold text-white/60">This folder is empty</p>
            <p className="mt-1 text-xs text-white/35">Use “Upload here” to add files.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {folders.map((f) => (
              <div key={f.prefix} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
                <button type="button" onClick={() => setPrefix(f.prefix)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-400/10 text-amber-300">
                    <Folder className="h-4.5 w-4.5" />
                  </span>
                  <span className="truncate text-sm font-semibold text-white/85">{f.name}/</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm({ type: "folder", key: f.prefix.replace(/\/$/, ""), name: f.name })}
                  aria-label={`Delete folder ${f.name}`}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/50 hover:border-rose-400/40 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}

            {files.map((f) => (
              <div key={f.key} className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5 sm:gap-3">
                <span className="min-w-0 flex-1 basis-52">
                  <span className="block truncate text-sm font-semibold text-white/85">{f.name}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/40">
                    <span>{fmtBytes(f.size)}</span>
                    {f.lastModified ? <span>{new Date(f.lastModified).toLocaleDateString()}</span> : null}
                    {f.cid ? <Badge tone="info">IPFS</Badge> : null}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  {f.url ? (
                    <>
                      <button type="button" onClick={() => void copy(f.url, f.key)} className={btnGhost}>
                        {copiedKey === f.key ? <Check className="h-3.5 w-3.5 text-fox-400" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedKey === f.key ? "Copied" : "Copy link"}
                      </button>
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className={btnGhost}>
                        Open
                      </a>
                    </>
                  ) : (
                    <span className="text-[11px] text-white/35">No gateway link</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirm({ type: "file", key: f.key, name: f.name })}
                    aria-label={`Delete ${f.name}`}
                    className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/50 hover:border-rose-400/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.type === "folder" ? `Delete folder “${confirm?.name}”?` : `Delete “${confirm?.name}”?`}
        message={
          confirm?.type === "folder"
            ? "Every file inside this folder is removed from Filebase. Titles that point to these files will stop playing. This cannot be undone."
            : "This file is removed from Filebase. Titles that point to it will stop playing. This cannot be undone."
        }
        confirmLabel="Delete"
        busy={deleting}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void doDelete()}
      />
    </div>
  );
}
