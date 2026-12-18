export type MovieType = "movie" | "short";

export type MediaStorage = "filebase" | "link";

export type Movie = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  poster_url: string | null;
  backdrop_url: string | null;
  year: number | null;
  rating: number | null;
  runtime_minutes: number | null;
  genres: string[];
  languages: string[];
  country: string | null;
  trailer_url: string | null;
  type: MovieType;
  featured: boolean;
  trending: boolean;
  published: boolean;
  download_enabled: boolean;
  tmdb_id?: number | null;
  director?: string | null;
  intro_start_seconds?: number | null;
  intro_end_seconds?: number | null;
  created_at: string;
  updated_at?: string;
};

export type MovieSource = {
  id: string;
  movie_id: string | null;
  episode_id?: string | null;
  label: string;
  quality: string | null;
  language: string;
  url: string;
  storage?: MediaStorage | null;
  file_key?: string | null;
  cid?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  subtitle_url: string | null;
  subtitle_label: string | null;
  is_default: boolean;
  sort: number;
};

export type SubtitleTrack = {
  id: string;
  movie_id: string | null;
  episode_id?: string | null;
  label: string;
  language: string;
  url: string;
  file_key?: string | null;
  cid?: string | null;
  is_default: boolean;
  sort: number;
};

export type Series = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  poster_url: string | null;
  backdrop_url: string | null;
  year: number | null;
  rating: number | null;
  genres: string[];
  languages: string[];
  country: string | null;
  featured: boolean;
  trending: boolean;
  published: boolean;
  tmdb_id?: number | null;
  director?: string | null;
  created_at: string;
};

export type Season = {
  id: string;
  series_id: string;
  season_number: number;
  title: string | null;
};

export type Episode = {
  id: string;
  season_id: string;
  series_id: string;
  episode_number: number;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  duration_minutes: number | null;
  air_date: string | null;
  intro_start_seconds?: number | null;
  intro_end_seconds?: number | null;
};

export type Announcement = {
  id: string;
  title: string;
  body: string;
  kind: "banner" | "modal";
  cta_label: string | null;
  cta_url: string | null;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at?: string;
};

export type FeatureFlags = {
  showHero: boolean;
  showPromoBanners: boolean;
  showBrowse: boolean;
  showShorts: boolean;
  showSeries: boolean;
  showDownloads: boolean;
  showComments: boolean;
  showAnnouncements: boolean;
  playerScrubPreview: boolean;
  playerScreenLock: boolean;
  playerAutoNext: boolean;
};

export type BackgroundPreset = "aurora" | "ember" | "ocean" | "grape" | "midnight";

export type SiteConfig = {
  siteName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  footerText: string;
  accent: string;
  background: BackgroundPreset;
  features: FeatureFlags;
};

export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  email: string | null;
  avatar_url: string | null;
  avatar_logo?: string | null;
  is_admin: boolean;
  reward_points: number;
};

export type CastRef = {
  id: string;
  name: string;
  profile_path: string | null;
  character_name?: string | null;
  job?: string | null;
};

export type StreamSource = MovieSource & { stream_url?: string };

export type CommentItem = {
  id: string;
  movie_id: string;
  user_id: string;
  content: string;
  spoiler?: boolean;
  likes?: number;
  created_at: string;
  profiles?: { username: string; display_name: string | null; avatar_url: string | null } | null;
};
