# Connecting the two Base44 websites to the shared Supabase backend

This document is the exact, copy-paste integration for **both** existing Base44 projects:

| Project | Domain | Role |
| --- | --- | --- |
| K Official | `https://k-entertainment.base44.app` | Main company site — shows company content + highlights shared from K— Updates |
| K— Updates | `https://ke-pulse-hub.base44.app` | Official newsroom — shows all published announcements |

**The integration method is a shared database, not shared URLs.** Both Base44 projects read the same
Supabase project (`nlfzqowahwlmczjhumjm`), so content is written once and appears on both.

## Why this works without deploying anything

The Base44 sites are read-only consumers. They query published rows over Supabase's public REST API
using the **publishable (anon) key**, which is designed to be public and is protected by Row Level
Security. No secret key, no server, and no deployment of this AppJet project is required for content
to appear on the two Base44 domains.

Only `status = 'published'` rows are readable by anonymous visitors (see the `public read published …`
policies in `supabase/schema.sql`). Drafts, scheduled posts, activity logs and notifications are not
exposed.

## Step 1 — Apply the schema (once)

Supabase Dashboard → **SQL Editor** → **New query** → paste the whole of `supabase/schema.sql` → **Run**.

It is idempotent and additive (`create table if not exists`, `on conflict do update`, `drop policy if
exists` then recreate). It never drops, truncates or resets a table, so existing records are preserved.
It creates the tables, foreign keys, indexes, updated-at triggers, RLS policies, the 12 storage buckets
with their policies, default settings, and the scheduled-publishing function.

Verify afterwards in the **Table Editor**: `announcements`, `artists`, `groups`, `releases`, `events`,
and in **Storage** all 12 buckets.

## Step 2 — Create the administrator (once)

Supabase Dashboard → **Authentication** → **Users** → **Add user** → **Create new user**:

- Email: `nacorshan@gmail.com`
- Tick **Auto Confirm User**
- Leave the password blank and choose **Send invite** (or use **Reset password** afterwards) — Supabase
  emails a secure single-use setup link. You choose the password; nobody else ever sees it.

Do **not** create the user twice. If `nacorshan@gmail.com` already exists, use **Reset password** on the
existing row instead.

Then add the profile row and confirm no other admin exists (Supabase → SQL Editor):

```sql
-- Promote exactly one administrator, idempotently.
insert into public.profiles (id, email, full_name, role)
select id, email, 'Administrator', 'admin'
from auth.users
where lower(email) = 'nacorshan@gmail.com'
on conflict (id) do update set role = 'admin', email = excluded.email;

-- Any other profile that claims admin must be demoted.
update public.profiles
   set role = 'editor'
 where role = 'admin'
   and lower(coalesce(email, '')) <> 'nacorshan@gmail.com';

-- Confirm: exactly one row.
select email, role from public.profiles where role = 'admin';
```

Authorization is enforced twice: `public.is_admin()` checks the JWT email against
`public.admin_email()`, and the server verifies the bearer token before every privileged request.
A frontend check alone is never trusted.

## Step 3 — Read shared content from Base44

Add this module to **each** Base44 project (Base44 → your project → Code / custom code). Paste your
**publishable** key where shown — it is public by design and safe in browser code. Never put the
`sb_secret_…` key in a Base44 project.

```js
// k-supabase.js — shared read layer for both Base44 sites
const SUPABASE_URL = 'https://nlfzqowahwlmczjhumjm.supabase.co';
const SUPABASE_ANON_KEY = 'PASTE_YOUR_SB_PUBLISHABLE_KEY_HERE'; // public key only

const HEADERS = {
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
};

async function rest(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`Supabase ${path} → ${res.status}: ${await res.text()}`);
  return res.json();
}

/** Public URL for a file stored in Supabase Storage. */
export function mediaUrl(bucket, path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path; // already absolute
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path.replace(/^\/+/, '')}`;
}

/** Announcement poster, falling back to the first gallery image. */
export function posterUrl(row) {
  return mediaUrl('announcement-images', row?.poster_path)
      || mediaUrl('announcement-images', row?.images?.[0])
      || null;
}

/* ── K— Updates (newsroom): every published item ───────────────────── */
export const getAnnouncements = (limit = 24) =>
  rest(
    'announcements?status=eq.published' +
    '&select=id,title,slug,category,excerpt,content,poster_path,images,published_at,is_pinned' +
    `&order=is_pinned.desc,published_at.desc&limit=${limit}`
  );

/* ── K Official (company): only items flagged for the homepage ─────── */
export const getOfficialHighlights = (limit = 6) =>
  rest(
    'announcements?status=eq.published&show_on_official=is.true' +
    '&select=id,title,slug,category,excerpt,poster_path,published_at' +
    `&order=is_pinned.desc,published_at.desc&limit=${limit}`
  );

/* ── Shared catalog used by K Official ─────────────────────────────── */
export const getArtists = () =>
  rest('artists?is_published=is.true&select=id,name,slug,photo_path,role,debut_date,bio&order=name.asc');

export const getGroups = () =>
  rest('groups?is_published=is.true&select=id,name,slug,logo_path,debut_date,description&order=name.asc');

export const getReleases = (limit = 12) =>
  rest(
    'releases?is_published=is.true&select=id,title,slug,cover_path,release_date,description,links' +
    `&order=release_date.desc&limit=${limit}`
  );

export const getEvents = () =>
  rest(
    'events?is_published=is.true&select=id,title,slug,starts_at,location,poster_path,status' +
    '&order=starts_at.desc'
  );
```

### Which query belongs to which site

| Site | Uses | Why |
| --- | --- | --- |
| **K— Updates** | `getAnnouncements()` | Its whole purpose is the published newsroom feed |
| **K Official** | `getOfficialHighlights()` | Company homepage shows announcements only when the admin ticked **Show on K Official** (`show_on_official = true`) |

That flag is the "where appropriate" control from your requirements: publishing in K— Updates does
**not** automatically push to K Official — the administrator decides per announcement in the dashboard.

### Image URLs

Buckets are public, so a stored path renders directly:

```
https://nlfzqowahwlmczjhumjm.supabase.co/storage/v1/object/public/announcement-images/<path>
```

Bucket names: `official-brand-assets`, `artist-profiles`, `artist-galleries`, `group-profiles`,
`group-galleries`, `album-artworks`, `release-media`, `announcement-images`, `news-images`,
`event-posters`, `merchandise-images`, `user-avatars`.

## Step 4 — Cross-site navigation on both domains

Each Base44 project's header must contain an absolute link to the other project:

- **K Official** header/footer → `<a href="https://ke-pulse-hub.base44.app">K— Updates</a>`
- **K— Updates** header/footer → `<a href="https://k-entertainment.base44.app">K Official</a>`

Use absolute URLs, never relative paths — the sites are separate origins. This project already
generates exactly these URLs (`server/lib/config.js`, `client/src/lib/site.js`) and the links are
verified at 1280px and 390px.

## Step 5 — Scheduled publishing

Publication is handled by the **database**, not by a visitor:

`supabase/schema.sql` installs `public.publish_due_content()`, which flips `status = 'scheduled'` rows
to `published` once `scheduled_for <= now()`, and schedules it with **pg_cron** every minute:

```sql
select cron.schedule('k-publish-due-content', '* * * * *', 'select public.publish_due_content();');
```

Timezones: the admin form accepts **Asia/Manila** wall-clock input, which the server converts to UTC
before storing (`scheduled_for` is `timestamptz`). Nothing is stored in local time, and rendering back
to the admin form converts to Manila again.

Because this runs inside Postgres, scheduled posts appear on both Base44 sites even if no one visits
either site and even if this AppJet app is not running. The app also runs a per-minute worker as a
second path; either one is sufficient.

Verify the cron job exists:

```sql
select jobid, jobname, schedule, active from cron.job where jobname = 'k-publish-due-content';
select * from public.publishing_log order by created_at desc limit 10;
```

If `pg_cron` is unavailable on your Supabase plan, the schema raises a notice instead of failing, and
the app worker covers scheduling.

## Step 6 — Verify the integration honestly

In the Supabase SQL Editor, with no app involved:

```sql
-- 1. Published content is visible to anonymous visitors (RLS check).
set role anon;
select count(*) as visible_announcements from public.announcements where status = 'published';
reset role;

-- 2. The two sites read different slices of the same table.
select
  count(*) filter (where status = 'published')                    as updates_site_total,
  count(*) filter (where status = 'published' and show_on_official) as official_site_total
from public.announcements;

-- 3. All 12 buckets exist and are public.
select id, public from storage.buckets order by id;
```

A published announcement with **Show on K Official** ticked must increase `official_site_total`; one
with it unticked must not. That is the proof of real cross-site integration — no copying of records.

## What I cannot do from here

I have no access to the Base44 projects. I cannot edit their code, deploy to them, or load
`*.base44.app` from this sandbox (third-party document loads are blocked). Until the steps above are
applied in each Base44 project, cross-domain synchronization is **prepared but unverified** — I will
not report it as complete.
