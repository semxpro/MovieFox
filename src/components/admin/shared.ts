export type SourceRow = {
  key: string;
  label: string;
  quality: string;
  language: string;
  url: string;
  storage: "filebase" | "link";
  file_key: string;
  cid: string;
  mime_type: string;
  size_bytes: number | null;
  is_default: boolean;
  sort: number;
};

export type SubtitleRow = {
  key: string;
  label: string;
  language: string;
  url: string;
  file_key: string;
  cid: string;
  is_default: boolean;
  sort: number;
};

export type FormState = {
  title: string;
  slug: string;
  description: string;
  poster_url: string;
  backdrop_url: string;
  year: string;
  rating: string;
  runtime_minutes: string;
  genres: string;
  languages: string;
  country: string;
  trailer_url: string;
  director: string;
  tmdb_id: string;
  type: "movie" | "short";
  featured: boolean;
  trending: boolean;
  published: boolean;
  download_enabled: boolean;
  sources: SourceRow[];
  subtitles: SubtitleRow[];
};

export const inputCls =
  "h-11 w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20";
export const areaCls =
  "w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20";
export const labelCls = "mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-white/45";
export const cardCls = "rounded-3xl border border-white/[0.08] bg-white/[0.035] backdrop-blur-xl";
export const btnGhost =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-bold text-white/80 transition hover:bg-white/10 disabled:opacity-50";
export const btnPrimary =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-fox-500 px-4 text-xs font-extrabold text-ink-950 transition hover:brightness-110 disabled:opacity-50";
export const btnDanger =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 text-xs font-bold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50";

export const DUB_LABELS = ["Original", "Bangla Dub", "Hindi Dub", "English Dub", "Tamil Dub", "Telugu Dub", "Malayalam Dub", "Urdu Dub"];
export const SUBTITLE_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "bn", label: "Bangla" },
  { code: "hi", label: "Hindi" },
  { code: "ur", label: "Urdu" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "ar", label: "Arabic" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
];

export function uid(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function emptySource(overrides: Partial<SourceRow> = {}): SourceRow {
  return {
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
    is_default: false,
    sort: 1,
    ...overrides,
  };
}

export function emptySubtitle(overrides: Partial<SubtitleRow> = {}): SubtitleRow {
  return {
    key: uid("sub"),
    label: "English",
    language: "en",
    url: "",
    file_key: "",
    cid: "",
    is_default: false,
    sort: 1,
    ...overrides,
  };
}

export function emptyForm(): FormState {
  return {
    title: "",
    slug: "",
    description: "",
    poster_url: "",
    backdrop_url: "",
    year: "",
    rating: "",
    runtime_minutes: "",
    genres: "",
    languages: "English",
    country: "",
    trailer_url: "",
    director: "",
    tmdb_id: "",
    type: "movie",
    featured: false,
    trending: true,
    published: true,
    download_enabled: true,
    sources: [emptySource({ is_default: true })],
    subtitles: [],
  };
}

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "title"
  );
}

export function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

export function fmtDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

/** Convert SRT subtitle text to WebVTT so browsers can render it. */
export function srtToVtt(text: string): string {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r/g, "");
  if (/^\s*WEBVTT/.test(clean)) return clean;
  const body = clean
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    .replace(/^\d+\s*\n(?=\d{2}:\d{2}:\d{2}\.\d{3})/gm, "");
  return `WEBVTT\n\n${body.trim()}\n`;
}

/** Read SRT/VTT file and return a .vtt File for upload. */
export async function ensureVttFile(file: File): Promise<File> {
  if (/\.vtt$/i.test(file.name)) return file;
  if (/\.srt$/i.test(file.name) || file.type === "application/x-subrip") {
    const text = await file.text();
    const vtt = srtToVtt(text);
    const name = file.name.replace(/\.srt$/i, ".vtt");
    return new File([vtt], name, { type: "text/vtt" });
  }
  return file;
}
