# MovieFox — Filebase storage & admin guide

MovieFox stores and streams every video with **Filebase** (S3 compatible storage + IPFS gateway). External direct URLs are supported as a secondary option. No other storage provider is used.

## 1. Environment variables

Set these on the server (Vercel → Project → Settings → Environment Variables, Production) or save them in **Admin → Storage**. Keys are read on the server only; they are never sent to the browser.

| Variable | Value |
| --- | --- |
| `FILEBASE_ACCESS_KEY` | Filebase access key ID |
| `FILEBASE_SECRET_KEY` | Filebase secret key (sensitive) |
| `FILEBASE_BUCKET` | `movie-fox` |
| `FILEBASE_ENDPOINT` | `https://s3.filebase.io` |
| `FILEBASE_GATEWAY_URL` | `https://bright-teal-earwig.myfilebase.com` |
| `FILEBASE_REGION` | `auto` |

Values saved in **Admin → Storage** override the environment variables. Use “Use server env keys only” to remove panel keys.

Security notes:
- Rotate keys in Filebase → Access Keys if a key is ever exposed. Then update the Vercel variable (or the panel) and redeploy.
- Browser uploads use short-lived presigned URLs signed on the server. The secret key stays on the server.
- The bucket CORS rule allows `GET, PUT, POST, DELETE, HEAD` for direct browser uploads.
- Playback uses the dedicated gateway: `https://bright-teal-earwig.myfilebase.com/ipfs/<CID>`.

## 2. Storage layout in the bucket

| Folder | Contents |
| --- | --- |
| `movies/<slug>/` | Full movie files and dubbed tracks |
| `episodes/<series-slug>/s<n>/` | Episode files and dubbed tracks |
| `subtitles/<slug>/` | WebVTT subtitle files (`.srt` is converted to `.vtt` on upload) |
| `thumbnails/` | Posters, backdrops and episode thumbnails |
| `branding/` | Logo and favicon |
| `uploads/` | Files uploaded from the File Manager root |

## 3. Admin Panel sections

- **Movies** — CRUD, poster/backdrop upload or link, multiple video/dub tracks, subtitle tracks with default selection, search and status filters.
- **Series** — series → seasons → episodes, each episode has its own tracks and subtitles.
- **File manager** — browse folders, upload files, copy gateway links, delete files or folders (with confirmation).
- **Announcements** — site-wide banners and modals with start/end schedule and on/off toggle.
- **Branding & theme** — site name, logo, favicon, footer text, accent colour, background preset, feature flags (sections, comments, downloads, player tools).
- **Storage** — Filebase credentials, connection test, key safety notes.
- **Integrations** — add/edit/enable/disable third-party APIs (base URL, webhook, key/secret) with a test connection button and masked keys.

The bottom **Upload Manager** stays on every admin tab. Each upload shows file name, target (movie / dub / episode / subtitle / thumbnail), MB done / total, speed, ETA and controls (pause, resume, cancel, retry).
Progress is saved in `localStorage`; file blobs are kept in IndexedDB when the browser allows. After a page reload the job resumes automatically; if the blob was not kept, pick the same file again to continue from the uploaded parts.

## 4. Player features

- Pause/play keeps the position; switching audio/dub or subtitle tracks keeps the position and does not restart the video.
- Timeline hover/drag shows a frame preview (canvas capture from a hidden video element).
- Skip buttons: ±10 s, ±1 min (also PageUp / PageDown on keyboard), ±5 s with arrow keys.
- Screen lock hides controls and ignores taps/seeks while playback continues; tap the unlock pill to unlock.
- Plugin registry (`src/lib/player-plugins.ts`): audio, subtitles, speed, aspect/zoom, sleep timer and next episode are registered plugins. Add more with `registerPlayerPlugin()`.

## 5. QA checklist

Direct upload
- [ ] Admin → Movies → Add movie → choose a video file. Bottom tray shows %, speed, ETA and MB done/total.
- [ ] Pause, resume, cancel and retry work. The gateway link is filled in the source automatically after completion.
- [ ] Movie page plays the file from `bright-teal-earwig.myfilebase.com/ipfs/…`.

Link upload
- [ ] Paste an external MP4 URL, press “Check link”, then save. Playback works.

Dub & subtitle attachment
- [ ] Add “Bangla Dub” track and a subtitle (upload `.srt` or `.vtt`, or link).
- [ ] Player settings lists audio tracks; switching keeps the current position.
- [ ] Default subtitle turns on automatically; switching subtitle does not reload the video.

Background upload recovery
- [ ] Start a large upload, reload the admin page. Job stays in the tray and resumes (or asks to reconnect the file).
- [ ] Closing the tab while uploading shows the browser leave warning.

Stop / skip / preview
- [ ] Pause and resume — no jump to 0:00, no double audio, controls stay consistent.
- [ ] Hover the timeline — frame preview and time tooltip follow the pointer.
- [ ] ±10 s, ±1 min buttons and PageUp/PageDown keep the timeline in sync.

Screen lock (mobile & desktop)
- [ ] Press the lock button during playback. Controls hide, taps/seeks do nothing, audio/video continues.
- [ ] Tap the “Screen locked · tap to unlock” pill. Controls return and playback continues.

Series, announcements, branding, integrations
- [ ] Admin → Series: create a series with 2 episodes and tracks; `/series/<slug>` plays and “next episode” works.
- [ ] Admin → Announcements: create a banner, turn it off/on, check the home page.
- [ ] Admin → Branding & theme: change accent/background/feature flag, save, refresh the home page.
- [ ] Admin → Integrations: add an API, test connection, verify the key stays masked after reload.

## 6. Database

Apply `supabase/migrations/20261218_filebase_upgrade.sql` once (or use `supabase/schema.sql` for a fresh project). `supabase/seed.sql` contains metadata only.
