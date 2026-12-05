# K ENTERTAINMENT — K Official + K— Updates

Two connected official websites served from **one** codebase, **one** Supabase database and
**one** Supabase Storage system.

| Website | Route | Purpose |
| --- | --- | --- |
| **K Official** | `/` | Main K Entertainment company website |
| **K— Updates** | `/updates` | Official announcements, news, releases and updates |
| **Admin** | `/admin` | Unified dashboard for both websites |

There is no audition, contestant, voting, ranking, elimination or judging feature in this project.

---

## 1. Connect the shared Supabase project

The application is complete and starts without credentials (the dashboard shows a setup notice
instead of failing). Two steps finish the connection:

### a. Environment variables

Add these in **Settings → Env Vars** for this branch (they are used by the deployed app):

| Variable | Where it comes from |
| --- | --- |
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `SUPABASE_ANON_KEY` | Same page → publishable key (`sb_publishable_…`) or legacy anon JWT. Public by design, used by the browser for sign-in |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page → secret key (`sb_secret_…`) or service_role JWT. **Server only, never sent to the browser** |

The server also accepts the aliases `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and
`SUPABASE_SERVICE_KEY`, and reports which key *type* it loaded (`sb_publishable`, `sb_secret`, `jwt`)
without ever printing a key value.

Optional: `K_OFFICIAL_URL` and `K_UPDATES_URL` if you ever want the cross-site links to point at a
separate domain. By default they point at `/` and `/updates` of this deployment, so no link is broken.

### b. Run the schema once

Open **Supabase → SQL Editor → New query**, paste [`supabase/schema.sql`](supabase/schema.sql) and run
it. It is idempotent and additive: it creates tables, foreign keys, indexes, triggers, Row Level
Security policies, storage buckets and the scheduled-publishing function. It does not drop or delete
existing data, so it is safe to run against a project that already has tables.

Alternative: connect the database in **Settings → Supabase → Verify database connection** and the
schema can be applied from here with a reviewed SQL run.

### c. The administrator account is created for you

On boot the server calls the Supabase Admin API with the secret key and, **only** for
`nacorshan@gmail.com`:

1. looks the account up (it never creates a duplicate),
2. creates it once with the email confirmed if it is missing,
3. guarantees the `profiles` row has `role = 'admin'`.

No password is created, stored or logged by this app. Open `/admin`, click **Email me a password setup
link** and set your own password through Supabase's recovery email. If Supabase reports that it did not
accept the request, set **Authentication → URL Configuration → Site URL** to this deployment's URL.

### d. Verify the integration

Sign in at `/admin`. The **Overview → Supabase connection** card shows the project URL, the loaded key
types, whether the schema and all 12 buckets exist, and the administrator's Auth + role state.

**Run integration test** executes the real end-to-end check from the server: database write/update,
Storage upload and public read, publish visibility on *both* websites, anonymous RLS read, the
scheduled-publishing worker, and admin-route protection. Every temporary row and test image is removed
at the end. It is not a mock — a red step means the live Supabase project needs attention.

---

## 2. Shared data model

All content is stored once, in one database, and read by both websites.

| Table | Shared by |
| --- | --- |
| `profiles`, `user_roles` | Admin authentication and roles |
| `artists`, `groups`, `artist_memberships` | K Official + K— Updates |
| `discography`, `releases` | K Official discography/releases + K— Updates releases |
| `events`, `merchandise` | K Official activities/merchandise + K— Updates events/merchandise |
| `announcements`, `news_articles` | K— Updates feed; announcements also appear on the K Official home page when *Show on K Official* is enabled |
| `site_settings`, `social_links`, `navigation_items` | Both websites' branding, copy and navigation |
| `media_assets` | Supabase Storage metadata |
| `publishing_log`, `activity_logs`, `notifications` | Scheduling history, admin audit trail |

Relationships use real foreign keys (`group_id`, `artist_id`, `release_id`, `event_id`) with indexes on
every foreign key and on the publishing columns. Nothing is duplicated between the two websites:
publishing an announcement on K— Updates makes it available to K Official through the same row.

## 3. Storage

Uploads never touch local or AppJet storage. Files are uploaded by the server to Supabase Storage
and only the path (`bucket/path`) is stored in the database, so images are replaced by updating the
record and cleaning up the previous object.

Buckets: `official-brand-assets`, `artist-profiles`, `artist-galleries`, `group-profiles`,
`group-galleries`, `album-artworks`, `release-media`, `announcement-images`, `news-images`,
`event-posters`, `merchandise-images`, `user-avatars`.

Uploads are validated on the server (JPG, PNG, WEBP; size limit enforced by both multer and the
bucket). Public buckets are readable by anyone; writes and deletes require an authenticated
administrator.

## 4. Security model

- Supabase Auth handles sign-in; the browser only ever holds the anon key.
- Every administrative request is verified **server-side**: the access token is validated against
  Supabase, and the email must equal `nacorshan@gmail.com`. Frontend checks are cosmetic only.
- The service-role key is read from the environment on the server and is never sent to the browser.
- Row Level Security is enabled on all content tables: visitors can read published rows only,
  authenticated administrators can write.
- All writes are validated against per-table field whitelists, so a request cannot set arbitrary
  columns.

## 5. Real scheduled publishing

Scheduled announcements and news articles publish without anyone visiting a website:

1. The Node server starts a worker at boot that runs every 60 seconds
   (`server/lib/schedule.js`), selecting `status = 'scheduled'` rows whose `scheduled_for` has passed
   in **database time**, then publishing them and writing `publishing_log`, `notifications` and
   `activity_logs` entries.
2. The same logic exists in the database as `public.publish_due_content()`, so `pg_cron` can run it
   independently (see the commented block at the end of the schema).
3. The admin dashboard also offers **Publish due now** for an immediate manual run.

Scheduling inputs are Asia/Manila wall clock and are stored as UTC timestamps; the dashboard and both
websites display them in Asia/Manila.

## 6. Local development

```bash
npm install
npm run dev      # server + built client on http://localhost:3000
npm test         # scheduling/worker unit tests
npm run build    # production client build
npm start        # production server (serves dist + API)
```

The production server listens on `0.0.0.0:$PORT` and serves both websites, the API and deep links
from a single process.

## 7. Admin dashboard

Overview · K Official content · Artists · Groups · Discography · Music releases · Events ·
K— Updates · Announcements · News management · Media library · Publishing schedule ·
Website settings · User management · Activity logs.

Editors include draft/publish/unpublish/archive controls, preview before publication, image and
gallery uploads, tracklists, platform links and social links.
