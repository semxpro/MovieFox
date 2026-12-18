-- MovieFox upgrade: Filebase storage, series/episodes, subtitles, announcements.
-- Run this once when you move to the Filebase storage system.

-- 1) Drop legacy storage settings that held old provider keys.
delete from public.app_settings where key in ('storage', 'storage_last_check');

-- 2) Clear legacy media links from before Filebase storage existed. Titles and
--    metadata stay; re-attach files from Admin -> Movies / Series afterwards.
delete from public.movie_sources;
update public.movies set poster_url = null, backdrop_url = null, trailer_url = null;

-- 3) Series / seasons / episodes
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

-- 4) Extend movie_sources for Filebase metadata and episode tracks
alter table public.movie_sources alter column movie_id drop not null;
alter table public.movie_sources add column if not exists episode_id uuid references public.episodes (id) on delete cascade;
alter table public.movie_sources add column if not exists storage text not null default 'link';
alter table public.movie_sources add column if not exists file_key text;
alter table public.movie_sources add column if not exists cid text;
alter table public.movie_sources add column if not exists mime_type text;
alter table public.movie_sources add column if not exists size_bytes bigint;
alter table public.movie_sources drop constraint if exists movie_sources_storage_check;
alter table public.movie_sources add constraint movie_sources_storage_check check (storage in ('filebase', 'link'));
alter table public.movie_sources drop constraint if exists movie_sources_owner_check;
alter table public.movie_sources add constraint movie_sources_owner_check check (movie_id is not null or episode_id is not null);
create index if not exists movie_sources_episode_idx on public.movie_sources (episode_id);

-- 5) Subtitles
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

-- 6) Announcements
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

-- 7) Triggers
drop trigger if exists series_touch_updated_at on public.series;
create trigger series_touch_updated_at before update on public.series
for each row execute function public.touch_updated_at();

drop trigger if exists announcements_touch_updated_at on public.announcements;
create trigger announcements_touch_updated_at before update on public.announcements
for each row execute function public.touch_updated_at();

-- 8) Row level security
alter table public.series enable row level security;
alter table public.seasons enable row level security;
alter table public.episodes enable row level security;
alter table public.subtitles enable row level security;
alter table public.announcements enable row level security;

drop policy if exists "series: public read" on public.series;
create policy "series: public read" on public.series for select using (published = true or public.is_admin());
drop policy if exists "series: admin write" on public.series;
create policy "series: admin write" on public.series for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "seasons: public read" on public.seasons;
create policy "seasons: public read" on public.seasons for select using (
  exists (select 1 from public.series s where s.id = public.seasons.series_id and (s.published = true or public.is_admin()))
);
drop policy if exists "seasons: admin write" on public.seasons;
create policy "seasons: admin write" on public.seasons for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "episodes: public read" on public.episodes;
create policy "episodes: public read" on public.episodes for select using (
  exists (select 1 from public.series s where s.id = public.episodes.series_id and (s.published = true or public.is_admin()))
);
drop policy if exists "episodes: admin write" on public.episodes;
create policy "episodes: admin write" on public.episodes for all to authenticated using (public.is_admin()) with check (public.is_admin());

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

drop policy if exists "announcements: public read" on public.announcements;
create policy "announcements: public read" on public.announcements for select using (active = true or public.is_admin());
drop policy if exists "announcements: admin write" on public.announcements;
create policy "announcements: admin write" on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());
