"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import {
  cancelUpload,
  clearFinishedUploads,
  fmtBytes,
  fmtEta,
  fmtSpeed,
  initUploads,
  pauseUpload,
  reattachFile,
  removeUpload,
  resumeUpload,
  retryUpload,
  useUploadJobs,
  type UploadJob,
} from "@/lib/upload-manager";

function statusText(job: UploadJob) {
  switch (job.status) {
    case "queued":
      return "Queued";
    case "uploading":
      return `${fmtSpeed(job.speed)} · ETA ${fmtEta(job.eta)}`;
    case "paused":
      return "Paused";
    case "needs-file":
      return "Choose the same file to resume";
    case "completing":
      return "Finalising on Filebase…";
    case "done":
      return "Uploaded";
    case "error":
      return job.error || "Failed";
    default:
      return "";
  }
}

function JobRow({ job, onCopy }: { job: UploadJob; onCopy: (url: string) => void }) {
  const pct = job.size ? Math.min(100, Math.round((job.loaded / job.size) * 100)) : 0;
  const [attachError, setAttachError] = useState("");

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-[13px] font-semibold text-white/90">{job.name}</p>
            <span className="rounded-full bg-fox-500/15 px-2 py-0.5 text-[10px] font-bold text-fox-300">{job.targetLabel || job.target}</span>
          </div>
          <p className="mt-0.5 text-[11px] tabular-nums text-white/45">
            {fmtBytes(job.loaded)} / {fmtBytes(job.size)} · {pct}% · <span className={job.status === "error" ? "text-rose-300" : job.status === "done" ? "text-fox-300" : ""}>{statusText(job)}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {job.status === "uploading" && (
            <button onClick={() => pauseUpload(job.id)} aria-label="Pause" className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/5 text-white/70 hover:bg-white/10">
              <Pause className="h-3.5 w-3.5" />
            </button>
          )}
          {(job.status === "paused" || job.status === "needs-file") && (
            <button onClick={() => resumeUpload(job.id)} aria-label="Resume" className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/5 text-white/70 hover:bg-white/10">
              <Play className="h-3.5 w-3.5" />
            </button>
          )}
          {(job.status === "error" || job.status === "paused") && (
            <button onClick={() => retryUpload(job.id)} aria-label="Retry" className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/5 text-white/70 hover:bg-white/10">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          {job.status === "done" && job.result?.url && (
            <button
              onClick={() => onCopy(job.result!.url)}
              aria-label="Copy file link"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-[11px] font-bold text-white/75 hover:bg-white/10"
            >
              <Copy className="h-3.5 w-3.5" /> Copy link
            </button>
          )}
          {job.status === "done" || job.status === "error" ? (
            <button onClick={() => removeUpload(job.id)} aria-label="Remove from list" className="grid h-8 w-8 place-items-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button onClick={() => void cancelUpload(job.id)} aria-label="Cancel" className="grid h-8 w-8 place-items-center rounded-lg text-white/45 hover:bg-white/10 hover:text-rose-300">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all ${job.status === "error" ? "bg-rose-400" : job.status === "done" ? "bg-fox-400" : job.status === "paused" ? "bg-amber-400" : "bg-fox-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {job.status === "needs-file" && (
        <div className="mt-2">
          <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 text-[11px] font-bold text-amber-200">
            <Upload className="h-3.5 w-3.5" /> Reconnect “{job.name}”
            <input
              type="file"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.currentTarget.value = "";
                if (!f) return;
                const res = await reattachFile(job.id, f);
                if (!res.ok) setAttachError(res.error);
                else setAttachError("");
              }}
            />
          </label>
          {attachError && <p className="mt-1 text-[11px] font-semibold text-rose-300">{attachError}</p>}
        </div>
      )}
    </div>
  );
}

export default function UploadTray() {
  const jobs = useUploadJobs();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void initUploads();
  }, []);

  useEffect(() => {
    if (jobs.some((j) => j.status === "uploading" || j.status === "queued" || j.status === "completing")) setOpen(true);
  }, [jobs]);

  if (jobs.length === 0) return null;

  const active = jobs.filter((j) => j.status === "uploading" || j.status === "queued" || j.status === "completing");
  const totalSize = active.reduce((a, j) => a + j.size, 0);
  const totalLoaded = active.reduce((a, j) => a + j.loaded, 0);
  const speed = active.reduce((a, j) => a + (j.status === "uploading" ? j.speed : 0), 0);
  const pct = totalSize ? Math.round((totalLoaded / totalSize) * 100) : 0;
  const failed = jobs.filter((j) => j.status === "error").length;

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex justify-center px-2 pb-2 sm:px-4 sm:pb-4">
      <div className="pointer-events-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-ink-900/95 shadow-[0_-10px_50px_-10px_rgba(0,0,0,0.9)] backdrop-blur-2xl">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-3 px-3 py-2.5 text-left sm:px-4"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-fox-500/15 text-fox-300">
            {active.length ? <CloudUpload className="h-4.5 w-4.5 animate-pulse" /> : <Check className="h-4.5 w-4.5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-white/90">
              {active.length
                ? `Uploading ${active.length} file${active.length > 1 ? "s" : ""} · ${pct}%`
                : failed
                  ? `${failed} upload${failed > 1 ? "s" : ""} failed`
                  : "Uploads · all finished"}
            </span>
            <span className="mt-1 flex items-center gap-2 text-[11px] tabular-nums text-white/45">
              {active.length ? (
                <>
                  <span className="h-1.5 w-28 overflow-hidden rounded-full bg-white/10 sm:w-44">
                    <span className="block h-full rounded-full bg-fox-500" style={{ width: `${pct}%` }} />
                  </span>
                  <span>
                    {fmtBytes(totalLoaded)} / {fmtBytes(totalSize)}
                  </span>
                  <span className="hidden sm:inline">· {fmtSpeed(speed)}</span>
                </>
              ) : (
                <span>{jobs.length} item{jobs.length > 1 ? "s" : ""} in the tray</span>
              )}
            </span>
          </span>
          {open ? <ChevronDown className="h-4 w-4 text-white/50" /> : <ChevronUp className="h-4 w-4 text-white/50" />}
        </button>

        {open && (
          <div className="max-h-[45vh] space-y-2 overflow-y-auto border-t border-white/[0.07] p-2.5 sm:p-3">
            {copied && <p className="px-1 text-[11px] font-semibold text-fox-300">Link copied.</p>}
            {jobs
              .slice()
              .sort((a, b) => b.createdAt - a.createdAt)
              .map((job) => (
                <JobRow key={job.id} job={job} onCopy={(url) => void copy(url)} />
              ))}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={clearFinishedUploads}
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-white/40 hover:text-white/80"
              >
                Clear finished
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
