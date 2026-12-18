"use client";

import { useSyncExternalStore } from "react";

export type UploadStatus = "queued" | "uploading" | "paused" | "needs-file" | "completing" | "done" | "error" | "canceled";

export type UploadTarget = "movie" | "dub" | "episode" | "subtitle" | "thumbnail" | "branding" | "file";

export type UploadResult = {
  key: string;
  cid: string;
  url: string;
  etag?: string;
};

export type UploadJob = {
  id: string;
  name: string;
  size: number;
  mime: string;
  folder: string;
  key: string;
  uploadId: string;
  partSize: number;
  status: UploadStatus;
  loaded: number;
  speed: number;
  eta: number | null;
  error: string;
  target: UploadTarget;
  targetLabel: string;
  rowKey: string;
  result: UploadResult | null;
  uploadedParts: Record<string, string>;
  blobStored: boolean;
  createdAt: number;
  updatedAt: number;
};

type Run = {
  jobId: string;
  paused: boolean;
  canceled: boolean;
  xhrs: Map<number, XMLHttpRequest>;
  progress: Map<number, number>;
  doneBytes: number;
};

const STORAGE_KEY = "moviefox.uploads.v1";
const DB_NAME = "moviefox-uploads";
const DB_STORE = "blobs";

let jobs: UploadJob[] = [];
let initialized = false;
const listeners = new Set<() => void>();
const memBlobs = new Map<string, File>();
const runs = new Map<string, Run>();
const EMPTY: UploadJob[] = [];

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getUploadJobs(): UploadJob[] {
  return jobs;
}

export function useUploadJobs(): UploadJob[] {
  return useSyncExternalStore(subscribe, getUploadJobs, () => EMPTY);
}

function persist() {
  try {
    const slim = jobs.map((j) => ({ ...j }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // storage full or disabled: jobs still live in memory
  }
}

function setJobs(next: UploadJob[]) {
  jobs = next;
  persist();
  emit();
}

function patchJob(id: string, patch: Partial<UploadJob>) {
  setJobs(jobs.map((j) => (j.id === id ? { ...j, ...patch, updatedAt: Date.now() } : j)));
}

// ---------------------------------------------------------------------------
// IndexedDB blob storage (lets interrupted uploads resume after reopening)
// ---------------------------------------------------------------------------

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(DB_STORE)) req.result.createObjectStore(DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function storeBlob(id: string, file: File | Blob): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put(file, id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function loadBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, "readonly");
      const req = tx.objectStore(DB_STORE).get(id);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function removeBlob(id: string) {
  memBlobs.delete(id);
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).delete(id);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function fmtBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i === 0 ? 0 : n / 1024 ** i >= 100 ? 0 : 1)} ${units[i]}`;
}

export function fmtSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return "0 MB/s";
  return `${fmtBytes(bytesPerSec)}/s`;
}

export function fmtEta(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "--";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function partSizeOf(job: UploadJob, partNumber: number) {
  const start = (partNumber - 1) * job.partSize;
  return Math.max(0, Math.min(job.partSize, job.size - start));
}

function doneBytes(job: UploadJob, uploaded: Record<string, string>) {
  let total = 0;
  for (const k of Object.keys(uploaded)) total += partSizeOf(job, Number(k));
  return total;
}

async function api<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/admin/filebase/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Upload request failed (${res.status}).`);
  return json as T;
}

// ---------------------------------------------------------------------------
// Public actions
// ---------------------------------------------------------------------------

export async function initUploads() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const saved = raw ? (JSON.parse(raw) as UploadJob[]) : [];
    if (Array.isArray(saved) && saved.length) {
      jobs = saved.filter((j) => j && j.id && j.status !== "canceled");
      emit();
    }
  } catch {
    // corrupted storage: start clean
  }

  let hasActive = false;
  for (const job of jobs) {
    if (job.status === "done" || job.status === "error" || job.status === "paused" || job.status === "needs-file") continue;
    hasActive = true;
    const blob = await loadBlob(job.id);
    if (blob) {
      memBlobs.set(job.id, new File([blob], job.name, { type: job.mime || blob.type || "application/octet-stream" }));
      patchJob(job.id, { blobStored: true, status: "queued" });
      void runJob(job.id);
    } else {
      patchJob(job.id, { blobStored: false, status: "needs-file", speed: 0 });
    }
  }
  if (hasActive) emit();
}

export function enqueueUpload(opts: {
  file: File;
  target: UploadTarget;
  targetLabel: string;
  rowKey?: string;
  folder: string;
}): string {
  const id = `up_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const job: UploadJob = {
    id,
    name: opts.file.name,
    size: opts.file.size,
    mime: opts.file.type || "application/octet-stream",
    folder: opts.folder,
    key: "",
    uploadId: "",
    partSize: 8 * 1024 * 1024,
    status: "queued",
    loaded: 0,
    speed: 0,
    eta: null,
    error: "",
    target: opts.target,
    targetLabel: opts.targetLabel,
    rowKey: opts.rowKey || "",
    result: null,
    uploadedParts: {},
    blobStored: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  memBlobs.set(id, opts.file);
  setJobs([...jobs, job]);
  void storeBlob(id, opts.file).then((ok) => {
    if (ok) patchJob(id, { blobStored: true });
  });
  void runJob(id);
  return id;
}

export function pauseUpload(id: string) {
  const run = runs.get(id);
  if (run) {
    run.paused = true;
    for (const xhr of run.xhrs.values()) {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
    }
  } else {
    patchJob(id, { status: "paused", speed: 0, eta: null });
  }
}

export function resumeUpload(id: string) {
  const job = jobs.find((j) => j.id === id);
  if (!job || job.status === "done" || job.status === "uploading" || job.status === "completing") return;
  patchJob(id, { status: "queued", error: "" });
  void runJob(id);
}

export function retryUpload(id: string) {
  resumeUpload(id);
}

export async function cancelUpload(id: string) {
  const run = runs.get(id);
  const job = jobs.find((j) => j.id === id);
  if (run) {
    run.canceled = true;
    for (const xhr of run.xhrs.values()) {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
    }
  }
  if (job?.uploadId && job.key) {
    api({ action: "abort", key: job.key, uploadId: job.uploadId }).catch(() => undefined);
  }
  await removeBlob(id);
  setJobs(jobs.filter((j) => j.id !== id));
}

export function removeUpload(id: string) {
  void removeBlob(id);
  setJobs(jobs.filter((j) => j.id !== id));
}

export function clearFinishedUploads() {
  const finished = jobs.filter((j) => j.status === "done" || j.status === "error");
  finished.forEach((j) => void removeBlob(j.id));
  setJobs(jobs.filter((j) => j.status !== "done" && j.status !== "error"));
}

export async function reattachFile(id: string, file: File) {
  const job = jobs.find((j) => j.id === id);
  if (!job) return { ok: false, error: "Upload not found." };
  if (file.size !== job.size) {
    return { ok: false, error: `That file is ${fmtBytes(file.size)} but the paused upload is ${fmtBytes(job.size)}. Choose the same file.` };
  }
  memBlobs.set(id, file);
  const stored = await storeBlob(id, file).catch(() => false);
  patchJob(id, { blobStored: stored, status: "queued", error: "", speed: 0, eta: null });
  void runJob(id);
  return { ok: true, error: "" };
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function updateFromRun(run: Run) {
  const job = jobs.find((j) => j.id === run.jobId);
  if (!job) return;
  let inFlight = 0;
  run.progress.forEach((v) => (inFlight += v));
  const loaded = Math.min(job.size, run.doneBytes + inFlight);
  const now = Date.now();
  const dt = (now - job.updatedAt) / 1000;
  let speed = job.speed;
  if (dt > 0.2) {
    const delta = loaded - job.loaded;
    const inst = delta > 0 ? delta / dt : 0;
    speed = job.speed > 0 ? job.speed * 0.55 + inst * 0.45 : inst;
  }
  const eta = speed > 1024 ? (job.size - loaded) / speed : null;
  patchJob(run.jobId, { loaded, speed, eta });
}

function uploadPartWithXhr(run: Run, url: string, blob: Blob, partNumber: number): Promise<{ ok: boolean; etag: string; aborted: boolean }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    run.xhrs.set(partNumber, xhr);
    xhr.open("PUT", url, true);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) run.progress.set(partNumber, ev.loaded);
    };
    xhr.onload = () => {
      run.xhrs.delete(partNumber);
      run.progress.delete(partNumber);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true, etag: xhr.getResponseHeader("etag") || "", aborted: false });
      } else {
        const code = (xhr.responseText || "").match(/<Code>([^<]+)<\/Code>/)?.[1] || "";
        resolve({ ok: false, etag: code || `Status ${xhr.status}`, aborted: false });
      }
    };
    xhr.onerror = () => {
      run.xhrs.delete(partNumber);
      run.progress.delete(partNumber);
      resolve({ ok: false, etag: "Network error", aborted: false });
    };
    xhr.onabort = () => {
      run.xhrs.delete(partNumber);
      run.progress.delete(partNumber);
      resolve({ ok: false, etag: "", aborted: true });
    };
    xhr.send(blob);
  });
}

async function runJob(id: string) {
  if (runs.has(id)) return;
  const job = jobs.find((j) => j.id === id);
  if (!job || job.status === "done") return;
  let file: Blob | null = memBlobs.get(id) || (await loadBlob(id));
  if (!file) {
    patchJob(id, { status: "needs-file", speed: 0, eta: null });
    return;
  }

  const run: Run = { jobId: id, paused: false, canceled: false, xhrs: new Map(), progress: new Map(), doneBytes: 0 };
  runs.set(id, run);
  const tick = setInterval(() => updateFromRun(run), 450);

  try {
    let current = jobs.find((j) => j.id === id)!;
    patchJob(id, { status: "uploading", error: "", speed: 0, eta: null });

    if (!current.uploadId) {
      const created = await api<{ key: string; uploadId: string; partSize: number }>({
        action: "create",
        folder: current.folder,
        name: current.name,
        size: current.size,
        contentType: current.mime,
        target: current.target,
        targetLabel: current.targetLabel,
      });
      current = { ...current, key: created.key, uploadId: created.uploadId, partSize: created.partSize || current.partSize };
      patchJob(id, { key: created.key, uploadId: created.uploadId, partSize: created.partSize || current.partSize });
    }

    // Recover parts that were already uploaded before a pause/crash.
    if (Object.keys(current.uploadedParts).length === 0 && current.loaded > 0) {
      try {
        const remote = await api<{ parts: { partNumber: number; etag: string }[] }>({
          action: "parts",
          key: current.key,
          uploadId: current.uploadId,
        });
        if (remote.parts?.length) {
          const uploaded = { ...current.uploadedParts };
          remote.parts.forEach((p) => (uploaded[String(p.partNumber)] = p.etag));
          current = { ...current, uploadedParts: uploaded };
          patchJob(id, { uploadedParts: uploaded });
        }
      } catch {
        // ignore, upload parts again
      }
    }

    const partSize = current.partSize;
    const totalParts = Math.max(1, Math.ceil(current.size / partSize));
    run.doneBytes = doneBytes(current, current.uploadedParts);
    patchJob(id, { loaded: run.doneBytes });

    const pending: number[] = [];
    for (let n = 1; n <= totalParts; n++) if (!current.uploadedParts[String(n)]) pending.push(n);

    let failure = "";
    let cursor = 0;
    const concurrency = 3;

    async function worker() {
      for (;;) {
        if (run.paused || run.canceled || failure) return;
        const idx = cursor++;
        if (idx >= pending.length) return;
        const partNumber = pending[idx];
        const start = (partNumber - 1) * partSize;
        const end = Math.min(current.size, start + partSize);
        let url = "";
        try {
          const signed = await api<{ url: string }>({ action: "part", key: current.key, uploadId: current.uploadId, partNumber });
          url = signed.url;
        } catch (e) {
          failure = e instanceof Error ? e.message : "Could not sign the upload part.";
          return;
        }
        if (run.paused || run.canceled) return;
        const slice = file!.slice(start, end);
        const res = await uploadPartWithXhr(run, url, slice, partNumber);
        if (run.paused || run.canceled) return;
        if (!res.ok) {
          failure = res.etag || "A part failed to upload.";
          return;
        }
        run.doneBytes += slice.size;
        const latest = jobs.find((j) => j.id === id);
        const uploaded = { ...(latest?.uploadedParts || {}), [String(partNumber)]: res.etag };
        patchJob(id, { uploadedParts: uploaded, loaded: Math.min(current.size, run.doneBytes) });
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, pending.length)) }, () => worker()));

    if (run.canceled) return;
    if (run.paused) {
      const latest = jobs.find((j) => j.id === id);
      if (latest) {
        const loaded = doneBytes(latest, latest.uploadedParts);
        patchJob(id, { status: "paused", speed: 0, eta: null, loaded });
      }
      return;
    }
    if (failure) throw new Error(failure);

    const latest = jobs.find((j) => j.id === id)!;
    patchJob(id, { status: "completing", speed: 0, eta: null, loaded: latest.size });
    const parts = Object.entries(latest.uploadedParts).map(([partNumber, etag]) => ({ partNumber: Number(partNumber), etag }));
    const done = await api<UploadResult & { ok: boolean }>({
      action: "complete",
      key: latest.key,
      uploadId: latest.uploadId,
      parts,
    });
    patchJob(id, {
      status: "done",
      loaded: latest.size,
      speed: 0,
      eta: null,
      error: "",
      result: { key: done.key || latest.key, cid: done.cid || "", url: done.url || "", etag: done.etag },
    });
  } catch (e) {
    if (!run.paused && !run.canceled) {
      patchJob(id, { status: "error", speed: 0, eta: null, error: e instanceof Error ? e.message : "Upload failed." });
    }
  } finally {
    clearInterval(tick);
    runs.delete(id);
  }
}

// Warn before leaving while uploads are running.
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    const active = jobs.some((j) => j.status === "uploading" || j.status === "queued" || j.status === "completing");
    if (active) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}
