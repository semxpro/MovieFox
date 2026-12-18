-- MovieFox database schema (Supabase / PostgreSQL)
-- Run this in the Supabase SQL editor, or apply it through the migration tooling.
-- Media is stored in Filebase (S3 compatible / IPFS gateway) or added as external links.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text,
  email text,
  avatar_url text,
  is_admin boolean not null default false,
  reward_points integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_key on public.profiles (lower(username));

create table if not exists public.movies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text,
  poster_url text,
  backdrop_url text,
  year integer,
  rating numeric(3, 1),
  runtime_minutes integer,
  genres text[] not null default '{}',
  languages text[] not null default '{}',
  country text,
  trailer_url text,
  type text not null default 'movie' check (type in ('movie', 'short')),
  featured boolean not null default false,
  trending boolean not null default false,
  published boolean not null default true,
  download_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists movies_created_idx on public.movies (created_at desc);
create index if not exists movies_trending_idx on public.movies (trending) where trending = true;
create index if not exists movies_featured_idx on public.movies (featured) where featured = true;
create index if not exists movies_genres_idx on public.movies using gin (genres);

create table if not exists public.series (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text,
  poster_url text,
  backdrop_url text,
  year integer,
  rating numeric(3, 1),
  genres text[] not null default '{}',
  languages text[] not null default '{}',
  country text,
  featured boolean not null default false,
  trending boolean not null default false,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists series_created_idx on public.series (created_at desc);

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.series (id) on delete cascade,
  season_number integer not null default 1,
  title text,
  created_at timestamptz not null default now(),
  unique (series_id, season_number)
);

create table if not exists public.episodes (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  series_id uuid not null references public.series (id) on delete cascade,
  episode_number integer not null default 1,
  title text not null,
  description text,
  thumbnail_url text,
  duration_minutes integer,
  air_date date,
  created_at timestamptz not null default now()
);

create index if not exists episodes_series_idx on public.episodes (series_id, episode_number);

create table if not exists public.movie_sources (
  id uuid primary key default gen_random_uuid(),
  movie_id uuid references public.movies (id) on delete cascade,
  episode_id uuid references public.episodes (id) on delete cascade,
  label text not null,
  quality text,
  language text not null default 'Original',
  url text not null,
  storage text not null default 'link' check (storage in ('filebase', 'link')),
  file_key text,
  cid text,
  mime_type text,
  size_bytes bigint,
  subtitle_url text,
  subtitle_label text,
  is_default boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  constraint movie_sources_owner_check check (movie_id is not null or episode_id is not null)
);

create index if not exists movie_sources_movie_idx on public.movie_sources (movie_id);
create index if not exists movie_sources_episode_idx on public.movie_sources (episode_id);

create table if not exists public.subtitles (
  id uuid primary key default gen_random_uuid(),
  movie_id uuid references public.movies (id) on delete cascade,
  episode_id uuid references public.episodes (id) on delete cascade,
  label text not null default 'English',
  language text not null default 'en',
  url text not null,
  file_key text,
  cid text,
  is_default boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  constraint subtitles_owner_check check (movie_id is not null or episode_id is not null)
);

create index if not exists subtitles_movie_idx on public.subtitles (movie_id);
create index if not exists subtitles_episode_idx on public.subtitles (episode_id);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  kind text not null default 'banner' check (kind in ('banner', 'modal')),
  cta_label text,
  cta_url text,
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.watchlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  movie_id uuid not null references public.movies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, movie_id)
);

create table if not exists public.watch_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  movie_id uuid not null references public.movies (id) on delete cascade,
  progress_seconds numeric not null default 0,
  duration_seconds numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, movie_id)
);

create table if not exists public.ratings (
  user_id uuid not null references auth.users (id) on delete cascade,
  movie_id uuid not null references public.movies (id) on delete cascade,
  score smallint not null check (score between 1 and 10),
  created_at timestamptz not null default now(),
  primary key (user_id, movie_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  movie_id uuid not null references public.movies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists comments_movie_idx on public.comments (movie_id, created_at desc);

create table if not exists public.reward_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reward_date date not null default ((now() at time zone 'utc')::date),
  points integer not null default 10,
  created_at timestamptz not null default now(),
  unique (user_id, reward_date)
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_admin = true
  );
$$;

-- Prevent normal users from granting themselves admin or editing reward points.
create or replace function public.guard_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    new.is_admin := old.is_admin;
  end if;
  if coalesce(current_setting('app.allow_points', true), '') <> 'on' then
    new.reward_points := old.reward_points;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_before_update on public.profiles;
create trigger guard_profile_before_update
before update on public.profiles
for each row execute function public.guard_profile();

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  final_username text;
  n integer := 0;
  admin_email text := 'semxpros@gmail.com';
begin
  base_username := lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', ''), '[^a-zA-Z0-9_]', '', 'g'));
  if base_username = '' then
    base_username := 'user_' || substr(new.id::text, 1, 8);
  end if;
  final_username := base_username;
  while exists (select 1 from public.profiles where lower(username) = lower(final_username)) loop
    n := n + 1;
    final_username := base_username || n::text;
  end loop;

  insert into public.profiles (id, username, display_name, email, is_admin)
  values (
    new.id,
    final_username,
    coalesce(new.raw_user_meta_data ->> 'display_name', final_username),
    new.email,
    lower(coalesce(new.email, '')) = admin_email
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Keep updated_at fresh for movies, series and announcements.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists movies_touch_updated_at on public.movies;
create trigger movies_touch_updated_at
before update on public.movies
for each row execute function public.touch_updated_at();

drop trigger if exists series_touch_updated_at on public.series;
create trigger series_touch_updated_at
before update on public.series
for each row execute function public.touch_updated_at();

drop trigger if exists announcements_touch_updated_at on public.announcements;
create trigger announcements_touch_updated_at
before update on public.announcements
for each row execute function public.touch_updated_at();

-- Daily reward claim (once per UTC day).
create or replace function public.claim_daily_reward()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  pts integer := 10;
  total integer;
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if exists (select 1 from public.reward_claims where user_id = uid and reward_date = today) then
    return jsonb_build_object('ok', false, 'error', 'already_claimed');
  end if;

  insert into public.reward_claims (user_id, reward_date, points)
  values (uid, today, pts)
  on conflict (user_id, reward_date) do nothing;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'already_claimed');
  end if;

  perform set_config('app.allow_points', 'on', true);
  update public.profiles set reward_points = reward_points + pts where id = uid
  returning reward_points into total;
  perform set_config('app.allow_points', 'off', true);

  return jsonb_build_object('ok', true, 'points', pts, 'total', coalesce(total, pts));
end;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.movies enable row level security;
alter table public.series enable row level security;
alter table public.seasons enable row level security;
alter table public.episodes enable row level security;
alter table public.movie_sources enable row level security;
alter table public.subtitles enable row level security;
alter table public.announcements enable row level security;
alter table public.watchlist enable row level security;
alter table public.watch_history enable row level security;
alter table public.ratings enable row level security;
alter table public.comments enable row level security;
alter table public.reward_claims enable row level security;
alter table public.app_settings enable row level security;

-- profiles
drop policy if exists "profiles: public read" on public.profiles;
create policy "profiles: public read" on public.profiles for select using (true);

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- movies
drop policy if exists "movies: public read" on public.movies;
create policy "movies: public read" on public.movies for select using (published = true or public.is_admin());

drop policy if exists "movies: admin write" on public.movies;
create policy "movies: admin write" on public.movies for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- series
drop policy if exists "series: public read" on public.series;
create policy "series: public read" on public.series for select using (published = true or public.is_admin());

drop policy if exists "series: admin write" on public.series;
create policy "series: admin write" on public.series for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- seasons
drop policy if exists "seasons: public read" on public.seasons;
create policy "seasons: public read" on public.seasons for select using (
  exists (select 1 from public.series s where s.id = public.seasons.series_id and (s.published = true or public.is_admin()))
);

drop policy if exists "seasons: admin write" on public.seasons;
create policy "seasons: admin write" on public.seasons for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- episodes
drop policy if exists "episodes: public read" on public.episodes;
create policy "episodes: public read" on public.episodes for select using (
  exists (select 1 from public.series s where s.id = public.episodes.series_id and (s.published = true or public.is_admin()))
);

drop policy if exists "episodes: admin write" on public.episodes;
create policy "episodes: admin write" on public.episodes for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- video sources (movies and episodes)
drop policy if exists "sources: public read" on public.movie_sources;
create policy "sources: public read" on public.movie_sources for select using (
  (movie_id is not null and exists (
    select 1 from public.movies m where m.id = movie_id and (m.published = true or public.is_admin())
  ))
  or (episode_id is not null and exists (
    select 1 from public.episodes e join public.series s on s.id = e.series_id
    where e.id = episode_id and (s.published = true or public.is_admin())
  ))
);

drop policy if exists "sources: admin write" on public.movie_sources;
create policy "sources: admin write" on public.movie_sources for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- subtitles
drop policy if exists "subtitles: public read" on public.subtitles;
create policy "subtitles: public read" on public.subtitles for select using (
  (movie_id is not null and exists (
    select 1 from public.movies m where m.id = movie_id and (m.published = true or public.is_admin())
  ))
  or (episode_id is not null and exists (
    select 1 from public.episodes e join public.series s on s.id = e.series_id
    where e.id = episode_id and (s.published = true or public.is_admin())
  ))
);

drop policy if exists "subtitles: admin write" on public.subtitles;
create policy "subtitles: admin write" on public.subtitles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- announcements
drop policy if exists "announcements: public read" on public.announcements;
create policy "announcements: public read" on public.announcements for select using (active = true or public.is_admin());

drop policy if exists "announcements: admin write" on public.announcements;
create policy "announcements: admin write" on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- watchlist
drop policy if exists "watchlist: own read" on public.watchlist;
create policy "watchlist: own read" on public.watchlist for select to authenticated using (auth.uid() = user_id);
drop policy if exists "watchlist: own insert" on public.watchlist;
create policy "watchlist: own insert" on public.watchlist for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "watchlist: own delete" on public.watchlist;
create policy "watchlist: own delete" on public.watchlist for delete to authenticated using (auth.uid() = user_id);

-- watch history
drop policy if exists "history: own read" on public.watch_history;
create policy "history: own read" on public.watch_history for select to authenticated using (auth.uid() = user_id);
drop policy if exists "history: own insert" on public.watch_history;
create policy "history: own insert" on public.watch_history for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "history: own update" on public.watch_history;
create policy "history: own update" on public.watch_history for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "history: own delete" on public.watch_history;
create policy "history: own delete" on public.watch_history for delete to authenticated using (auth.uid() = user_id);

-- ratings
drop policy if exists "ratings: public read" on public.ratings;
create policy "ratings: public read" on public.ratings for select using (true);
drop policy if exists "ratings: own write" on public.ratings;
create policy "ratings: own write" on public.ratings for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- comments
drop policy if exists "comments: public read" on public.comments;
create policy "comments: public read" on public.comments for select using (true);
drop policy if exists "comments: own insert" on public.comments;
create policy "comments: own insert" on public.comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "comments: own update" on public.comments;
create policy "comments: own update" on public.comments for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "comments: own delete" on public.comments;
create policy "comments: own delete" on public.comments for delete to authenticated using (auth.uid() = user_id);

-- reward claims
drop policy if exists "rewards: own read" on public.reward_claims;
create policy "rewards: own read" on public.reward_claims for select to authenticated using (auth.uid() = user_id);

-- app settings: no public policies -> service role only (admin API uses the service key)
