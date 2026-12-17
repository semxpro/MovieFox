"use client";

import { useState } from "react";
import { CloudUpload, Loader2, Search } from "lucide-react";
import { inputCls, type FormState } from "@/components/admin/shared";

type ArchiveResult = {
  title: string;
  description: string;
  year: string;
  creator: string;
  poster: string;
  videos: { name: string; format: string; size: number; url: string }[];
  subtitles: string[];
};

export default function ArchiveTools({
  form,
  onFill,
  onAddVideo,
  onAttachSubtitle,
}: {
  form: FormState;
  onFill: (patch: Partial<FormState>) => void;
  onAddVideo: (v: { name: string; url: string }) => void;
  onAttachSubtitle: (url: string) => void;
}) {
  const [iaId, setIaId] = useState("");
  const [iaLoading, setIaLoading] = useState(false);
  const [iaError, setIaError] = useState("");
  const [iaResult, setIaResult] = useState<ArchiveResult | null>(null);

  const [upIdentifier, setUpIdentifier] = useState("");
  const [upTitle, setUpTitle] = useState("");
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upProgress, setUpProgress] = useState<number | null>(null);
  const [upMessage, setUpMessage] = useState("");
  const [upError, setUpError] = useState("");

  async function fetchArchive() {
    setIaError("");
    setIaResult(null);
    const id = iaId.trim();
    if (!id) return setIaError("Enter an Internet Archive identifier.");
    setIaLoading(true);
    try {
      const res = await fetch(`/api/admin/archive?identifier=${encodeURIComponent(id)}`);
      const json = await res.json();
      if (!res.ok) {
        setIaError(json.error || "Could not fetch that item.");
      } else {
        setIaResult(json);
        onFill({
          title: form.title || json.title,
          description: form.description || json.description,
          year: form.year || json.year,
          poster_url: form.poster_url || json.poster,
          backdrop_url: form.backdrop_url || json.poster,
        });
      }
    } catch {
      setIaError("Network error while contacting Internet Archive.");
    }
    setIaLoading(false);
  }

  function uploadToArchive() {
    setUpError("");
    setUpMessage("");
    if (!upIdentifier.trim()) return setUpError("Enter an item identifier (letters, numbers, . _ -).");
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(upIdentifier.trim()))
      return setUpError("Identifier can only use letters, numbers, dots, dashes and underscores.");
    if (!upFile) return setUpError("Choose a video file to upload.");
    setUpProgress(0);
    fetch("/api/admin/storage/credentials")
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          setUpError(data.error || "Storage keys are missing.");
          setUpProgress(null);
          return;
        }
        const id = upIdentifier.trim();
        const file = upFile;
        const target = `https://s3.us.archive.org/${encodeURIComponent(id)}/${encodeURIComponent(file.name)}`;
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", target);
        xhr.setRequestHeader("Authorization", `LOW ${data.accessKey}:${data.secretKey}`);
        xhr.setRequestHeader("x-archive-auto-make-bucket", "1");
        xhr.setRequestHeader("x-archive-meta-mediatype", "movies");
        xhr.setRequestHeader("x-archive-meta-title", upTitle.trim() || form.title || file.name);
        xhr.setRequestHeader("x-archive-meta-collection", data.collection || "opensource_movies");
        xhr.setRequestHeader("x-archive-meta-description", form.description || "Uploaded with MovieFox");
        xhr.setRequestHeader("x-archive-keep-old-version", "1");
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) setUpProgress(Math.round((ev.loaded / ev.total) * 100));
        };
        xhr.onload = () => {
          setUpProgress(null);
          if (xhr.status >= 200 && xhr.status < 300) {
            const url = `https://archive.org/download/${id}/${encodeURIComponent(file.name)}`;
            setUpMessage(`Uploaded. Direct link: ${url}`);
            onAddVideo({ name: file.name, url });
          } else {
            setUpError(`Internet Archive refused the upload (status ${xhr.status}). Check the keys and identifier.`);
          }
        };
        xhr.onerror = () => {
          setUpProgress(null);
          setUpError(
            "The browser upload was blocked (network or CORS). The keys work on the server side. Use “Import from Internet Archive” after uploading with an S3 tool, or paste a direct video URL."
          );
        };
        xhr.send(file);
      })
      .catch(() => {
        setUpError("Could not get upload credentials.");
        setUpProgress(null);
      });
  }

  return (
    <section className="glass space-y-4 rounded-3xl p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">
        <CloudUpload className="h-5 w-5 text-fox-400" /> Internet Archive
      </h2>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4">
          <p className="text-sm font-bold text-white/85">Import from an existing item</p>
          <p className="mt-1 text-xs leading-relaxed text-white/45">
            Use this for films you uploaded to archive.org or public-domain titles. Paste the item identifier (the part
            after archive.org/details/).
          </p>
          <div className="mt-3 flex gap-2">
            <input value={iaId} onChange={(e) => setIaId(e.target.value)} className={inputCls} placeholder="my-film-identifier" />
            <button
              type="button"
              onClick={fetchArchive}
              disabled={iaLoading}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-fox-500/20 px-4 text-xs font-bold text-fox-300 transition hover:bg-fox-500/30 disabled:opacity-50"
            >
              {iaLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />} Fetch
            </button>
          </div>
          {iaError && <p className="mt-2 text-xs font-semibold text-rose-400">{iaError}</p>}
          {iaResult && (
            <div className="mt-3 space-y-2">
              <p className="text-xs font-bold text-white/80">{iaResult.title}</p>
              {iaResult.videos.length === 0 && (
                <p className="text-xs text-amber-300">No playable MP4/WebM files found in this item.</p>
              )}
              {iaResult.videos.map((v) => (
                <div key={v.name} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-white/80">{v.name}</span>
                    <span className="text-[10px] text-white/40">
                      {v.format} · {(v.size / 1048576).toFixed(0)} MB
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onAddVideo({ name: v.name, url: v.url })}
                    className="shrink-0 rounded-full bg-fox-500/15 px-3 py-1.5 text-[11px] font-bold text-fox-300 hover:bg-fox-500/25"
                  >
                    + Add
                  </button>
                </div>
              ))}
              {iaResult.subtitles.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() =>
                    onAttachSubtitle(
                      `https://archive.org/download/${encodeURIComponent(iaResult.poster.split("/").pop() || iaId.trim())}/${encodeURIComponent(name)}`
                    )
                  }
                  className="block w-full rounded-xl border border-dashed border-white/15 px-3 py-2 text-left text-[11px] font-semibold text-white/55 hover:border-fox-500/40 hover:text-fox-300"
                >
                  + Attach subtitle: {name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4">
          <p className="text-sm font-bold text-white/85">Upload a new file to Internet Archive</p>
          <p className="mt-1 text-xs leading-relaxed text-white/45">
            Creates a new item in your archive.org account and adds it as a source. Keep files under 1 GB for the most
            reliable browser upload.
          </p>
          <div className="mt-3 space-y-2.5">
            <input
              value={upIdentifier}
              onChange={(e) => setUpIdentifier(e.target.value)}
              className={inputCls}
              placeholder="Item identifier (e.g. moviefox-my-film)"
            />
            <input value={upTitle} onChange={(e) => setUpTitle(e.target.value)} className={inputCls} placeholder="Item title (optional)" />
            <input
              type="file"
              accept="video/mp4,video/webm,video/*"
              onChange={(e) => setUpFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-white/60 file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-white/80 hover:file:bg-white/15"
            />
            <button
              type="button"
              onClick={uploadToArchive}
              disabled={upProgress !== null}
              className="fox-gradient inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
            >
              {upProgress !== null ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CloudUpload className="h-3.5 w-3.5" />}
              {upProgress !== null ? `Uploading… ${upProgress}%` : "Upload to Internet Archive"}
            </button>
            {upError && <p className="text-xs font-semibold text-rose-400">{upError}</p>}
            {upMessage && <p className="break-all text-xs font-semibold text-fox-300">{upMessage}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
