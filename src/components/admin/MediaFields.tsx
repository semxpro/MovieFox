"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  CloudUpload,
  Link2,
  Loader2,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  cancelUpload,
  enqueueUpload,
  fmtBytes,
  fmtSpeed,
  pauseUpload,
  resumeUpload,
  retryUpload,
  useUploadJobs,
  type UploadJob,
  type UploadTarget,
} from "@/lib/upload-manager";
import {
  DUB_LABELS,
  SUBTITLE_LANGUAGES,
  areaCls,
  btnGhost,
  ensureVttFile,
  inputCls,
  labelCls,
  uid,
  type SourceRow,
  type SubtitleRow,
} from "@/components/admin/shared";

function useRowJob(rowKey: string): UploadJob | undefined {
  const jobs = useUploadJobs();
  if (!rowKey) return undefined;
  const mine = jobs.filter((j) => j.rowKey === rowKey).sort((a, b) => b.createdAt - a.createdAt);
  return mine[0];
}

function RowJobStatus({ job }: { job: UploadJob }) {
  if (!job) return null;
  const pct = job.size ? Math.min(100, Math.round((job.loaded / job.size) * 100)) : 0;
  return (
    <div className="mt-2 rounded-xl border border-white/[0.07] bg-black/25 px-3 py-2">
      <div className="flex items-center gap-2 text-[11px]">
        <span className="min-w-0 flex-1 truncate font-semibold text-white/70">{job.name}</span>
        {job.status === "done" ? (
          <span className="inline-flex items-center gap-1 font-bold text-fox-300">
            <Check className="h-3 w-3" /> Uploaded
          </span>
        ) : job.status === "error" ? (
          <span className="font-bold text-rose-300">Failed</span>
        ) : job.status === "paused" || job.status === "needs-file" ? (
          <span className="font-bold text-amber-300">{job.status === "paused" ? "Paused" : "File needed"}</span>
        ) : (
          <span className="tabular-nums text-white/50">
            {pct}% · {fmtSpeed(job.speed)}
          </span>
        )}
        <div className="flex items-center gap-1">
          {job.status === "uploading" && (
            <button type="button" onClick={() => pauseUpload(job.id)} aria-label="Pause upload" className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white">
              <Pause className="h-3.5 w-3.5" />
            </button>
          )}
          {(job.status === "paused" || job.status === "needs-file") && (
            <button type="button" onClick={() => resumeUpload(job.id)} aria-label="Resume upload" className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white">
              <Play className="h-3.5 w-3.5" />
            </button>
          )}
          {(job.status === "error" || job.status === "paused") && (
            <button type="button" onClick={() => retryUpload(job.id)} aria-label="Retry upload" className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white">
              <Upload className="h-3.5 w-3.5" />
            </button>
          )}
          {job.status !== "done" && (
            <button type="button" onClick={() => void cancelUpload(job.id)} aria-label="Cancel upload" className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-rose-300">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
      {job.status !== "done" && (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-fox-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      {job.status === "error" && <p className="mt-1 text-[11px] font-semibold text-rose-300">{job.error}</p>}
      {job.status === "done" && job.result?.url && (
        <p className="mt-1 truncate text-[10px] text-white/35">Gateway link applied automatically.</p>
      )}
    </div>
  );
}

function LinkCheck({
  url,
  onResult,
}: {
  url: string;
  onResult?: (info: { ok: boolean; contentType?: string; size?: number | null; error?: string }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<{ ok: boolean; text: string } | null>(null);

  async function check() {
    setBusy(true);
    setInfo(null);
    try {
      const res = await fetch("/api/admin/link-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const json = await res.json();
      onResult?.(json);
      if (json.ok) {
        setInfo({
          ok: true,
          text: `Reachable${json.contentType ? ` · ${json.contentType}` : ""}${json.size ? ` · ${fmtBytes(Number(json.size))}` : ""}`,
        });
      } else {
        setInfo({ ok: false, text: json.error || `Link answered with status ${json.status || "?"}` });
      }
    } catch {
      setInfo({ ok: false, text: "Network error while checking the link." });
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={check} disabled={busy || !/^https?:\/\//i.test(url)} className={btnGhost}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
        Check link
      </button>
      {info && <span className={`text-[11px] font-semibold ${info.ok ? "text-fox-300" : "text-rose-300"}`}>{info.text}</span>}
    </div>
  );
}

export function ImageField({
  label,
  value,
  onChange,
  folder,
  rowKey,
  targetLabel,
  target = "thumbnail",
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  folder: string;
  rowKey: string;
  targetLabel: string;
  target?: UploadTarget;
}) {
  const job = useRowJob(rowKey);
  const appliedRef = useRef("");

  useEffect(() => {
    if (job?.status === "done" && job.result?.url && appliedRef.current !== job.id) {
      appliedRef.current = job.id;
      onChange(job.result.url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.status, job?.id]);

  function pick(file: File | null | undefined) {
    if (!file) return;
    enqueueUpload({ file, target, targetLabel, rowKey, folder });
  }

  return (
    <div>
      <label className={labelCls}>{label}</label>
      <div className="flex items-start gap-3">
        <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/5">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : null}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <input value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} placeholder="https://…/image.jpg or upload" />
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-bold text-white/80 hover:bg-white/10">
              <CloudUpload className="h-3.5 w-3.5" /> Upload image
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.currentTarget.value = ""; }} />
            </label>
            <LinkCheck url={value} />
          </div>
        </div>
      </div>
      {job ? <RowJobStatus job={job} /> : null}
    </div>
  );
}

function SourceCard({
  row,
  index,
  folder,
  target,
  titleHint,
  canRemove,
  onChange,
  onRemove,
  onVideoDuration,
}: {
  row: SourceRow;
  index: number;
  folder: string;
  target: UploadTarget;
  titleHint: string;
  canRemove: boolean;
  onChange: (patch: Partial<SourceRow>) => void;
  onRemove: () => void;
  onVideoDuration?: (minutes: number) => void;
}) {
  const [mode, setMode] = useState<"file" | "link">(row.storage === "filebase" ? "file" : "link");
  const job = useRowJob(row.key);
  const appliedRef = useRef("");

  useEffect(() => {
    if (job?.status === "done" && job.result?.url && appliedRef.current !== job.id) {
      appliedRef.current = job.id;
      onChange({
        url: job.result.url,
        storage: "filebase",
        file_key: job.result.key,
        cid: job.result.cid,
        mime_type: job.mime,
        size_bytes: job.size,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.status, job?.id]);

  function pickFile(file: File | null | undefined) {
    if (!file) return;
    if (onVideoDuration && /^video\//i.test(file.type)) {
      try {
        const probeUrl = URL.createObjectURL(file);
        const probe = document.createElement("video");
        probe.preload = "metadata";
        probe.onloadedmetadata = () => {
          if (Number.isFinite(probe.duration) && probe.duration > 0) onVideoDuration(Math.max(1, Math.round(probe.duration / 60)));
          URL.revokeObjectURL(probeUrl);
        };
        probe.onerror = () => URL.revokeObjectURL(probeUrl);
        probe.src = probeUrl;
      } catch {
        // duration probe is best-effort
      }
    }
    const uploadTarget: UploadTarget = target === "movie" && row.language && row.language !== "Original" ? "dub" : target;
    enqueueUpload({
      file,
      target: uploadTarget,
      targetLabel: `${titleHint || "Media"} · ${row.language || row.label}`,
      rowKey: row.key,
      folder,
    });
  }

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/25 p-3.5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-white/40">
          {target === "episode" ? "Episode source" : target === "dub" ? "Audio / dub track" : "Source"} {index + 1}
        </span>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/55">
            <input
              type="checkbox"
              checked={row.is_default}
              onChange={(e) => onChange({ is_default: e.target.checked })}
              className="accent-fox-500"
            />
            Default
          </label>
          {canRemove && (
            <button type="button" onClick={onRemove} aria-label="Remove source" className="text-white/40 hover:text-rose-400">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={labelCls}>Label</label>
          <input value={row.label} onChange={(e) => onChange({ label: e.target.value })} className={inputCls} placeholder="1080p" />
        </div>
        <div>
          <label className={labelCls}>Quality</label>
          <input value={row.quality} onChange={(e) => onChange({ quality: e.target.value })} className={inputCls} placeholder="HD / SD / 4K" />
        </div>
        <div>
          <label className={labelCls}>Audio / language</label>
          <input
            value={row.language}
            onChange={(e) => onChange({ language: e.target.value })}
            className={inputCls}
            list="dub-labels"
            placeholder="Original / Bangla Dub"
          />
          <datalist id="dub-labels">
            {DUB_LABELS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-2 inline-flex rounded-xl border border-white/10 bg-white/[0.04] p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setMode("file")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${mode === "file" ? "bg-fox-500 text-ink-950" : "text-white/60 hover:text-white"}`}
          >
            <Upload className="h-3 w-3" /> Upload to Filebase
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("link");
              if (row.storage !== "link") onChange({ storage: "link", file_key: "", cid: "" });
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${mode === "link" ? "bg-fox-500 text-ink-950" : "text-white/60 hover:text-white"}`}
          >
            <Link2 className="h-3 w-3" /> Direct link
          </button>
        </div>

        {mode === "file" ? (
          <div className="rounded-xl border border-dashed border-white/15 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-fox-500/15 px-4 text-xs font-bold text-fox-300 transition hover:bg-fox-500/25">
                <CloudUpload className="h-4 w-4" /> Choose video file
                <input
                  type="file"
                  accept="video/*,.mkv,.m4v,.mp4,.webm"
                  className="hidden"
                  onChange={(e) => {
                    pickFile(e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
              <span className="text-[11px] text-white/40">
                Chunked upload runs in the background. You can keep editing while it uploads.
              </span>
            </div>
            {row.url && row.storage === "filebase" ? (
              <p className="mt-2 break-all text-[11px] text-fox-300/80">
                {row.cid ? `CID ${row.cid} · ` : ""}Stored on Filebase{row.size_bytes ? ` · ${fmtBytes(row.size_bytes)}` : ""}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <label className={labelCls}>Direct video URL *</label>
            <input
              value={row.url}
              onChange={(e) => onChange({ url: e.target.value, storage: "link", file_key: "", cid: "" })}
              className={inputCls}
              placeholder="https://cdn.example.com/movie.mp4"
            />
            <div className="mt-2">
              <LinkCheck url={row.url} />
            </div>
          </div>
        )}
      </div>

      {job ? <RowJobStatus job={job} /> : null}
    </div>
  );
}

export function SourcesEditor({
  sources,
  onChange,
  folder,
  target,
  titleHint,
  addLabel = "Add track",
  onVideoDuration,
}: {
  sources: SourceRow[];
  onChange: (next: SourceRow[]) => void;
  folder: string;
  target: UploadTarget;
  titleHint: string;
  addLabel?: string;
  onVideoDuration?: (minutes: number) => void;
}) {
  function update(key: string, patch: Partial<SourceRow>) {
    onChange(
      sources.map((s) => {
        if (s.key !== key) {
          if (patch.is_default) return { ...s, is_default: false };
          return s;
        }
        return { ...s, ...patch };
      })
    );
  }

  function add() {
    const first = sources.length === 0;
    onChange([
      ...sources.map((s) => (first ? s : { ...s, is_default: s.is_default && first })),
      {
        key: uid("src"),
        label: "1080p",
        quality: "HD",
        language: "Original",
        url: "",
        storage: "filebase",
        file_key: "",
        cid: "",
        mime_type: "",
        size_bytes: null,
        is_default: first,
        sort: sources.length + 1,
      },
    ]);
  }

  return (
    <div className="space-y-3">
      {sources.length === 0 && (
        <p className="rounded-2xl border border-dashed border-white/10 py-6 text-center text-xs text-white/35">
          No tracks yet. Add a file upload or a direct link.
        </p>
      )}
      {sources.map((s, i) => (
        <SourceCard
          key={s.key}
          row={s}
          index={i}
          folder={folder}
          target={target}
          titleHint={titleHint}
          canRemove={sources.length > 1}
          onChange={(patch) => update(s.key, patch)}
          onRemove={() => onChange(sources.filter((x) => x.key !== s.key))}
          onVideoDuration={onVideoDuration}
        />
      ))}
      <button type="button" onClick={add} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-bold text-white/80 hover:bg-white/10">
        <Plus className="h-3.5 w-3.5" /> {addLabel}
      </button>
    </div>
  );
}

function SubtitleCard({
  row,
  index,
  folder,
  titleHint,
  onChange,
  onRemove,
}: {
  row: SubtitleRow;
  index: number;
  folder: string;
  titleHint: string;
  onChange: (patch: Partial<SubtitleRow>) => void;
  onRemove: () => void;
}) {
  const [mode, setMode] = useState<"file" | "link">(row.file_key ? "file" : "link");
  const [converting, setConverting] = useState(false);
  const job = useRowJob(row.key);
  const appliedRef = useRef("");

  useEffect(() => {
    if (job?.status === "done" && job.result?.url && appliedRef.current !== job.id) {
      appliedRef.current = job.id;
      onChange({ url: job.result.url, file_key: job.result.key, cid: job.result.cid });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.status, job?.id]);

  async function pickFile(file: File | null | undefined) {
    if (!file) return;
    setConverting(true);
    try {
      const vtt = await ensureVttFile(file);
      enqueueUpload({
        file: vtt,
        target: "subtitle",
        targetLabel: `${titleHint || "Media"} · subtitle ${row.label}`,
        rowKey: row.key,
        folder,
      });
    } catch {
      // ignore conversion error; user can retry
    }
    setConverting(false);
  }

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/25 p-3.5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-white/40">Subtitle {index + 1}</span>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/55">
            <input type="checkbox" checked={row.is_default} onChange={(e) => onChange({ is_default: e.target.checked })} className="accent-fox-500" />
            Default
          </label>
          <button type="button" onClick={onRemove} aria-label="Remove subtitle" className="text-white/40 hover:text-rose-400">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Label</label>
          <input
            value={row.label}
            onChange={(e) => {
              const label = e.target.value;
              const found = SUBTITLE_LANGUAGES.find((l) => l.label.toLowerCase() === label.trim().toLowerCase());
              onChange({ label, ...(found ? { language: found.code } : {}) });
            }}
            list="subtitle-langs"
            className={inputCls}
            placeholder="English"
          />
          <datalist id="subtitle-langs">
            {SUBTITLE_LANGUAGES.map((l) => (
              <option key={l.code} value={l.label} />
            ))}
          </datalist>
        </div>
        <div>
          <label className={labelCls}>Language code</label>
          <input value={row.language} onChange={(e) => onChange({ language: e.target.value })} className={inputCls} placeholder="en" />
        </div>
      </div>

      <div className="mt-3 mb-2 inline-flex rounded-xl border border-white/10 bg-white/[0.04] p-0.5 text-[11px] font-bold">
        <button
          type="button"
          onClick={() => setMode("file")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${mode === "file" ? "bg-fox-500 text-ink-950" : "text-white/60 hover:text-white"}`}
        >
          <Upload className="h-3 w-3" /> Upload .vtt / .srt
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("link");
            onChange({ file_key: "", cid: "" });
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${mode === "link" ? "bg-fox-500 text-ink-950" : "text-white/60 hover:text-white"}`}
        >
          <Link2 className="h-3 w-3" /> Direct link
        </button>
      </div>

      {mode === "file" ? (
        <div className="rounded-xl border border-dashed border-white/15 p-3">
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-fox-500/15 px-4 text-xs font-bold text-fox-300 transition hover:bg-fox-500/25">
            {converting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />} Choose subtitle file
            <input
              type="file"
              accept=".vtt,.srt,text/vtt,application/x-subrip"
              className="hidden"
              onChange={(e) => {
                void pickFile(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
          </label>
          <p className="mt-2 text-[11px] text-white/40">.srt files are converted to WebVTT automatically before upload.</p>
          {row.url ? <p className="mt-1 break-all text-[11px] text-fox-300/80">Stored on Filebase{row.cid ? ` · CID ${row.cid}` : ""}</p> : null}
        </div>
      ) : (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
          <label className={labelCls}>Subtitle URL (.vtt, .srt) *</label>
          <input
            value={row.url}
            onChange={(e) => onChange({ url: e.target.value, file_key: "", cid: "" })}
            className={inputCls}
            placeholder="https://cdn.example.com/subtitles.vtt"
          />
          <div className="mt-2">
            <LinkCheck url={row.url} />
          </div>
        </div>
      )}
      {job ? <RowJobStatus job={job} /> : null}
    </div>
  );
}

export function SubtitlesEditor({
  subtitles,
  onChange,
  folder,
  titleHint,
}: {
  subtitles: SubtitleRow[];
  onChange: (next: SubtitleRow[]) => void;
  folder: string;
  titleHint: string;
}) {
  function update(key: string, patch: Partial<SubtitleRow>) {
    onChange(
      subtitles.map((s) => {
        if (s.key !== key) {
          if (patch.is_default) return { ...s, is_default: false };
          return s;
        }
        return { ...s, ...patch };
      })
    );
  }

  return (
    <div className="space-y-3">
      {subtitles.length === 0 && (
        <p className="rounded-2xl border border-dashed border-white/10 py-6 text-center text-xs text-white/35">
          No subtitles attached yet.
        </p>
      )}
      {subtitles.map((s, i) => (
        <SubtitleCard
          key={s.key}
          row={s}
          index={i}
          folder={folder}
          titleHint={titleHint}
          onChange={(patch) => update(s.key, patch)}
          onRemove={() => onChange(subtitles.filter((x) => x.key !== s.key))}
        />
      ))}
      <button
        type="button"
        onClick={() => onChange([...subtitles, { key: uid("sub"), label: "English", language: "en", url: "", file_key: "", cid: "", is_default: subtitles.length === 0, sort: subtitles.length + 1 }])}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-bold text-white/80 hover:bg-white/10"
      >
        <Plus className="h-3.5 w-3.5" /> Add subtitle
      </button>
    </div>
  );
}
