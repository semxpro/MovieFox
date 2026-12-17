export type SourceRow = {
  key: string;
  label: string;
  quality: string;
  language: string;
  url: string;
  subtitle_url: string;
  subtitle_label: string;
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
  type: "movie" | "short";
  featured: boolean;
  trending: boolean;
  published: boolean;
  download_enabled: boolean;
  sources: SourceRow[];
};

export const inputCls =
  "h-11 w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 text-sm outline-none transition placeholder:text-white/25 focus:border-fox-500/60 focus:ring-2 focus:ring-fox-500/20";

export const labelCls = "mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-white/45";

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
    type: "movie",
    featured: false,
    trending: true,
    published: true,
    download_enabled: true,
    sources: [
      {
        key: "s1",
        label: "1080p",
        quality: "HD",
        language: "Original",
        url: "",
        subtitle_url: "",
        subtitle_label: "",
        is_default: true,
        sort: 1,
      },
    ],
  };
}
