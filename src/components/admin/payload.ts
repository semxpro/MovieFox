import type { SourceRow, SubtitleRow } from "@/components/admin/shared";

export function sourcePayload(s: SourceRow, index: number) {
  return {
    label: s.label.trim() || "HD",
    quality: s.quality.trim() || null,
    language: s.language.trim() || "Original",
    url: s.url.trim(),
    storage: s.storage === "filebase" || s.cid ? "filebase" : "link",
    file_key: s.file_key.trim() || null,
    cid: s.cid.trim() || null,
    mime_type: s.mime_type.trim() || null,
    size_bytes: s.size_bytes ?? null,
    is_default: s.is_default || index === 0,
    sort: index + 1,
  };
}

export function subtitlePayload(s: SubtitleRow, index: number) {
  return {
    label: s.label.trim() || "English",
    language: s.language.trim() || "en",
    url: s.url.trim(),
    file_key: s.file_key.trim() || null,
    cid: s.cid.trim() || null,
    is_default: s.is_default || index === 0,
    sort: index + 1,
  };
}

export function validSources(sources: SourceRow[]) {
  return sources.filter((s) => /^https?:\/\//i.test(s.url.trim()));
}

export function validSubtitles(subtitles: SubtitleRow[]) {
  return subtitles.filter((s) => /^https?:\/\//i.test(s.url.trim()));
}
