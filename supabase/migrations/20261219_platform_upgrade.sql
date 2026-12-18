-- MovieFox platform upgrade: avatars, cast, TMDB metadata, watch tracking, comments, leaderboard, calendar, watch party.
-- Safe to run more than once.

-- Profiles: preset logo id (5 built-in logos) + avatar_url (Supabase Storage public URL only).
alter table public.profiles add column if not exists avatar_logo text not null default 'fox';

-- Movies / series metadata from TMDB (all editable by admin).
alter table public.movies add column if not exists tmdb_id integer;
alter table public.movies add column if not exists director text;
alter table public.movies add column if not exists intro_start_seconds integer;
alter table public.movies add column if not exists intro_end_seconds integer;
alter table public.series add column if not exists tmdb_id integer;
alter table public.series add column if not exists director text;
alter table public.episodes add column if not exists intro_start_seconds integer;
alter table public.episodes add column if not exists intro_end_seconds integer;
alter table public.episodes add column if not exists tmdb_still_url text;
alter table public.episodes add column if not exists overview text;

-- Comments: spoiler guard + like counter.
alter table public.comments add column if not exists spoiler boolean not null default false;
alter table public.comments add column if not exists likes integer not null default 0;

create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create or replace function public.sync_comment_likes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.comments set likes = likes + 1 where id = new.comment_id;
  elsif tg_op = 'DELETE' then
    update public.comments set likes = greatest(0, likes - 1) where id = old.comment_id;
  end if;
  return null;
end;
$$;

drop trigger if exists comment_likes_sync on public.comment_likes;
create trigger comment_likes_sync
after insert or delete on public.comment_likes
for each row execute function public.sync_comment_likes();

-- Cast & crew (shared for movies and series).
create table if not exists public.cast_members (
  id uuid primary key default gen_random_uuid(),
  tmdb_id integer,
  name text not null,
  profile_path text,
  role text not null default 'actor' check (role in ('actor', 'director', 'writer', 'crew')),
  created_at timestamptz not null default now()
);
create unique index if not exists cast_members_name_lower_key on public.cast_members (lower(name));
create index if not exists cast_members_tmdb_idx on public.cast_members (tmdb_id);

create table if not exists public.title_cast (
  media_type text not null check (media_type in ('movie', 'series')),
  media_id uuid not null,
  cast_member_id uuid not null references public.cast_members (id) on delete cascade,
  character_name text,
  department text,
  job text,
  sort integer not null default 0,
  primary key (media_type, media_id, cast_member_id, job)
);
create index if not exists title_cast_media_idx on public.title_cast (media_type, media_id);
create index if not exists title_cast_member_idx on public.title_cast (cast_member_id);

-- Search analytics for the cheap auto-suggestion engine.
create table if not exists public.search_events (
  id bigserial primary key,
  user_id uuid references auth.users (id) on delete set null,
  query text not null,
  media_type text,
  created_at timestamptz not null default now()
);
create index if not exists search_events_query_idx on public.search_events (lower(query));
create index if not exists search_events_user_idx on public.search_events (user_id, created_at desc);

-- Admin background upload + TMDB analysis tracker.
create table if not exists public.upload_jobs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users (id) on delete set null,
  title text,
  media_type text not null default 'movie',
  upload_kind text not null default 'video',
  file_key text,
  query text,
  status text not null default 'uploading' check (status in ('uploading', 'analyzing', 'analyzed', 'failed', 'saved')),
  analysis jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists upload_jobs_touch on public.upload_jobs;
create trigger upload_jobs_touch before update on public.upload_jobs for each row execute function public.touch_updated_at();

-- Episode progress (cross-device resume for series).
create table if not exists public.episode_watch_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  episode_id uuid not null references public.episodes (id) on delete cascade,
  series_id uuid references public.series (id) on delete cascade,
  progress_seconds numeric not null default 0,
  duration_seconds numeric not null default 0,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);

alter table public.watch_history add column if not exists completed boolean not null default false;

-- Release calendar + reminders.
create table if not exists public.release_events (
  id uuid primary key default gen_random_uuid(),
  media_type text not null default 'movie' check (media_type in ('movie', 'series', 'episode')),
  title text not null,
  synopsis text,
  poster_url text,
  release_date timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists release_events_date_idx on public.release_events (release_date);

create table if not exists public.reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id uuid not null references public.release_events (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

-- Watch party rooms (server API only).
create table if not exists public.watch_parties (
  code text primary key,
  movie_id uuid not null references public.movies (id) on delete cascade,
  host_id uuid references auth.users (id) on delete set null,
  position_seconds numeric not null default 0,
  playing boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Leaderboard view: total watch time and completed titles. Guest-safe columns only.
create or replace view public.leaderboard_view as
select
  p.id,
  p.username,
  p.display_name,
  p.avatar_url,
  p.avatar_logo,
  coalesce(m.watch_seconds, 0) + coalesce(e.watch_seconds, 0) as watch_seconds,
  coalesce(m.completed, 0) + coalesce(e.completed, 0) as completed_count
from public.profiles p
left join (
  select user_id, sum(progress_seconds) as watch_seconds, count(*) filter (where completed) as completed
  from public.watch_history group by user_id
) m on m.user_id = p.id
left join (
  select user_id, sum(progress_seconds) as watch_seconds, count(*) filter (where completed) as completed
  from public.episode_watch_history group by user_id
) e on e.user_id = p.id
where coalesce(m.watch_seconds, 0) + coalesce(e.watch_seconds, 0) > 0;

grant select on public.leaderboard_view to anon, authenticated;

-- RLS for new tables.
alter table public.comment_likes enable row level security;
alter table public.cast_members enable row level security;
alter table public.title_cast enable row level security;
alter table public.search_events enable row level security;
alter table public.upload_jobs enable row level security;
alter table public.episode_watch_history enable row level security;
alter table public.release_events enable row level security;
alter table public.reminders enable row level security;
alter table public.watch_parties enable row level security;

drop policy if exists "comment_likes: public read" on public.comment_likes;
create policy "comment_likes: public read" on public.comment_likes for select using (true);
drop policy if exists "comment_likes: own write" on public.comment_likes;
create policy "comment_likes: own write" on public.comment_likes for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "cast: public read" on public.cast_members;
create policy "cast: public read" on public.cast_members for select using (true);
drop policy if exists "cast: admin write" on public.cast_members;
create policy "cast: admin write" on public.cast_members for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "title_cast: public read" on public.title_cast;
create policy "title_cast: public read" on public.title_cast for select using (true);
drop policy if exists "title_cast: admin write" on public.title_cast;
create policy "title_cast: admin write" on public.title_cast for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- search_events, upload_jobs, watch_parties: service role only (no policies).

drop policy if exists "episode history: own read" on public.episode_watch_history;
create policy "episode history: own read" on public.episode_watch_history for select to authenticated using (auth.uid() = user_id);
drop policy if exists "episode history: own write" on public.episode_watch_history;
create policy "episode history: own write" on public.episode_watch_history for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "releases: public read" on public.release_events;
create policy "releases: public read" on public.release_events for select using (true);
drop policy if exists "releases: admin write" on public.release_events;
create policy "releases: admin write" on public.release_events for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "reminders: own" on public.reminders;
create policy "reminders: own" on public.reminders for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Supabase Storage bucket for user avatars/logos ONLY (never Filebase).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

drop policy if exists "avatars: public read" on storage.objects;
create policy "avatars: public read" on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists "avatars: own insert" on storage.objects;
create policy "avatars: own insert" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars: own update" on storage.objects;
create policy "avatars: own update" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars: own delete" on storage.objects;
create policy "avatars: own delete" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
