type SourceInput = {
  label?: string;
  quality?: string | null;
  language?: string;
  url?: string;
  storage?: string;
  file_key?: string | null;
  cid?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  is_default?: boolean;
  sort?: number;
};

type SubtitleInput = {
  label?: string;
  language?: string;
  url?: string;
  file_key?: string | null;
  cid?: string | null;
  is_default?: boolean;
  sort?: number;
};

export function cleanSources(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is SourceInput => Boolean(s && typeof s === "object"))
    .map((s, i) => {
      const url = (s.url || "").toString().trim();
      const isFilebase = s.storage === "filebase" || Boolean(s.cid);
      return {
        label: (s.label || "HD").toString().trim().slice(0, 40) || "HD",
        quality: s.quality ? s.quality.toString().trim().slice(0, 20) : null,
        language: (s.language || "Original").toString().trim().slice(0, 40) || "Original",
        url,
        storage: isFilebase ? "filebase" : "link",
        file_key: s.file_key ? s.file_key.toString().trim().slice(0, 300) : null,
        cid: s.cid ? s.cid.toString().trim().slice(0, 120) : null,
        mime_type: s.mime_type ? s.mime_type.toString().trim().slice(0, 100) : null,
        size_bytes: s.size_bytes && Number.isFinite(Number(s.size_bytes)) ? Number(s.size_bytes) : null,
        is_default: Boolean(s.is_default),
        sort: typeof s.sort === "number" ? s.sort : i + 1,
      };
    })
    .filter((s) => /^https?:\/\//i.test(s.url));
}

export function cleanSubtitles(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is SubtitleInput => Boolean(s && typeof s === "object"))
    .map((s, i) => ({
      label: (s.label || "English").toString().trim().slice(0, 60) || "English",
      language: (s.language || "en").toString().trim().slice(0, 20) || "en",
      url: (s.url || "").toString().trim(),
      file_key: s.file_key ? s.file_key.toString().trim().slice(0, 300) : null,
      cid: s.cid ? s.cid.toString().trim().slice(0, 120) : null,
      is_default: Boolean(s.is_default),
      sort: typeof s.sort === "number" ? s.sort : i + 1,
    }))
    .filter((s) => /^https?:\/\//i.test(s.url));
}
