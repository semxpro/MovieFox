export type MovieType = "movie" | "short";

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
  created_at: string;
  updated_at?: string;
};

export type MovieSource = {
  id: string;
  movie_id: string;
  label: string;
  quality: string | null;
  language: string;
  url: string;
  subtitle_url: string | null;
  subtitle_label: string | null;
  is_default: boolean;
  sort: number;
};

export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  email: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  reward_points: number;
};

export type CommentItem = {
  id: string;
  movie_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profiles?: { username: string; display_name: string | null; avatar_url: string | null } | null;
};
