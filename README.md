# MovieFox

MovieFox is a premium Next.js 15 movie and series streaming platform with a Supabase backend, Filebase S3 storage and IPFS gateway playback.

## Features

- Public catalog: movies, series, seasons, episodes, dubs and subtitles.
- Dark glassmorphic admin panel at `/admin` (admin: `semxpros@gmail.com`).
- Upload Manager: browser multipart upload to Filebase S3, pause/resume/cancel, resume across sessions.
- Branding, theme, feature flags, announcements and integrations management.
- Video player: multi-source switching, subtitle tracks, ±10s/±60s skip, scrub preview, screen lock, sleep timer and next episode.
- Playback through the Filebase IPFS gateway (`https://<gateway>/ipfs/<cid>`).

## Setup

1. Copy `.env.example` to `.env.local` and fill Supabase values.
2. Apply `supabase/schema.sql`, `supabase/seed.sql` and `supabase/migrations/20261218_filebase_upgrade.sql` in the Supabase SQL editor.
3. Add Filebase credentials in Admin → Storage or as `FILEBASE_*` environment variables. See [docs/filebase-setup.md](docs/filebase-setup.md).
4. Run `npm install` and `npm run dev`.

## Storage

All media is stored in Filebase S3 bucket and served from the Filebase IPFS gateway. Keys never reach the browser; uploads use presigned URLs generated on the server.
