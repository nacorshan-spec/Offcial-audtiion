-- =====================================================================
-- K ENTERTAINMENT — SHARED SUPABASE SCHEMA
-- K Official  +  K— Updates   (ONE database, ONE storage system)
-- ---------------------------------------------------------------------
-- Run this once in your existing Supabase project:
--   Supabase Dashboard → SQL Editor → New query → paste → Run
-- Safe to re-run: every statement is idempotent.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 0. HELPERS
-- ---------------------------------------------------------------------

-- The ONLY authorized administrator for both websites.
create or replace function public.admin_email()
returns text
language sql
immutable
as $$ select 'nacorshan@gmail.com'::text $$;

-- True when the current JWT belongs to the authorized administrator.
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(lower(auth.jwt() ->> 'email'), '') = public.admin_email();
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

-- 1.1 Profiles / user accounts ----------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null unique,
  full_name    text,
  role         text not null default 'viewer' check (role in ('admin','editor','viewer')),
  avatar_path  text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 1.2 Groups ----------------------------------------------------------
create table if not exists public.groups (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  slug           text not null unique,
  profile        text,
  logo_path      text,
  debut_date     date,
  debut_info     text,
  socials        jsonb not null default '{}'::jsonb,
  gallery        jsonb not null default '[]'::jsonb,
  status         text not null default 'active' check (status in ('active','inactive','upcoming','disbanded')),
  is_published   boolean not null default true,
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- 1.3 Artists ---------------------------------------------------------
create table if not exists public.artists (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  slug               text not null unique,
  bio                text,
  profile_image_path text,
  group_id           uuid references public.groups(id) on delete set null,
  debut_date         date,
  position           text,
  socials            jsonb not null default '{}'::jsonb,
  gallery            jsonb not null default '[]'::jsonb,
  status             text not null default 'active' check (status in ('active','inactive','trainee','former')),
  is_published       boolean not null default true,
  sort_order         integer not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists artists_group_idx on public.artists(group_id);

-- 1.4 Artist memberships ---------------------------------------------
create table if not exists public.artist_memberships (
  id          uuid primary key default gen_random_uuid(),
  artist_id   uuid not null references public.artists(id) on delete cascade,
  group_id    uuid not null references public.groups(id) on delete cascade,
  position    text,
  joined_at   date,
  left_at     date,
  is_current  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (artist_id, group_id, joined_at)
);
create index if not exists memberships_group_idx on public.artist_memberships(group_id);

-- 1.5 Discography -----------------------------------------------------
create table if not exists public.discography (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  slug          text not null unique,
  artist_id     uuid references public.artists(id) on delete set null,
  group_id      uuid references public.groups(id) on delete set null,
  release_type  text not null default 'single' check (release_type in ('single','mini-album','studio-album','ep','compilation','ost','repackage')),
  release_date  date,
  cover_path    text,
  description   text,
  is_published  boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists discography_artist_idx on public.discography(artist_id);
create index if not exists discography_group_idx on public.discography(group_id);
create index if not exists discography_date_idx on public.discography(release_date desc);

-- 1.6 Music releases --------------------------------------------------
create table if not exists public.releases (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  slug            text not null unique,
  discography_id  uuid references public.discography(id) on delete set null,
  artist_id       uuid references public.artists(id) on delete set null,
  group_id        uuid references public.groups(id) on delete set null,
  cover_path      text,
  release_date    date,
  description     text,
  platform_links  jsonb not null default '{}'::jsonb,
  tracklist       jsonb not null default '[]'::jsonb,
  is_published    boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists releases_date_idx on public.releases(release_date desc);
create index if not exists releases_artist_idx on public.releases(artist_id);

-- 1.7 Events / activities --------------------------------------------
create table if not exists public.events (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  slug          text not null unique,
  description   text,
  starts_at     timestamptz not null default now(),
  ends_at       timestamptz,
  location      text,
  poster_path   text,
  status        text not null default 'upcoming' check (status in ('upcoming','ongoing','completed','cancelled')),
  is_published  boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists events_starts_idx on public.events(starts_at desc);

-- 1.8 Announcements (K— Updates, shared with K Official) --------------
create table if not exists public.announcements (
  id                uuid primary key default gen_random_uuid(),
  title             text not null,
  slug              text not null unique,
  category          text not null default 'announcement'
                    check (category in ('announcement','artist-update','group-update','music-release','event','merchandise','notice')),
  excerpt           text,
  content           text,
  poster_path       text,
  images            jsonb not null default '[]'::jsonb,
  status            text not null default 'draft' check (status in ('draft','scheduled','published','archived')),
  published_at      timestamptz,
  scheduled_for     timestamptz,
  show_on_official  boolean not null default true,
  is_pinned         boolean not null default false,
  author_email      text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists announcements_status_idx on public.announcements(status, published_at desc);
create index if not exists announcements_sched_idx on public.announcements(scheduled_for) where status = 'scheduled';
create index if not exists announcements_category_idx on public.announcements(category);

-- 1.9 News articles (editorial, shared) ------------------------------
create table if not exists public.news_articles (
  id                uuid primary key default gen_random_uuid(),
  title             text not null,
  slug              text not null unique,
  category          text not null default 'news',
  excerpt           text,
  content           text,
  hero_image_path   text,
  status            text not null default 'draft' check (status in ('draft','scheduled','published','archived')),
  published_at      timestamptz,
  scheduled_for     timestamptz,
  show_on_official  boolean not null default true,
  author_email      text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists news_status_idx on public.news_articles(status, published_at desc);
create index if not exists news_sched_idx on public.news_articles(scheduled_for) where status = 'scheduled';

-- 1.10 Merchandise ----------------------------------------------------
create table if not exists public.merchandise (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  slug          text not null unique,
  description   text,
  price         numeric(12,2),
  currency      text not null default 'PHP',
  image_path    text,
  gallery       jsonb not null default '[]'::jsonb,
  status        text not null default 'available' check (status in ('available','preorder','sold-out','coming-soon','archived')),
  external_url  text,
  is_published  boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 1.11 Website settings ----------------------------------------------
create table if not exists public.site_settings (
  key         text primary key,
  value       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- 1.12 Navigation settings -------------------------------------------
create table if not exists public.navigation_items (
  id          uuid primary key default gen_random_uuid(),
  site        text not null default 'official' check (site in ('official','updates')),
  label       text not null,
  href        text not null,
  sort_order  integer not null default 0,
  is_visible  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 1.13 Social media links --------------------------------------------
create table if not exists public.social_links (
  id          uuid primary key default gen_random_uuid(),
  site        text not null default 'both' check (site in ('official','updates','both')),
  platform    text not null,
  label       text,
  url         text not null,
  sort_order  integer not null default 0,
  is_visible  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 1.14 Media library --------------------------------------------------
create table if not exists public.media_assets (
  id            uuid primary key default gen_random_uuid(),
  bucket        text not null,
  path          text not null,
  public_url    text,
  mime_type     text,
  size_bytes    bigint,
  width         integer,
  height        integer,
  uploaded_by   text,
  created_at    timestamptz not null default now(),
  unique (bucket, path)
);

-- 1.15 Activity logs --------------------------------------------------
create table if not exists public.activity_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_email  text,
  action       text not null,
  entity_type  text,
  entity_id    text,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists activity_created_idx on public.activity_logs(created_at desc);

-- 1.16 Notifications --------------------------------------------------
create table if not exists public.notifications (
  id             uuid primary key default gen_random_uuid(),
  title          text not null,
  body           text,
  level          text not null default 'info' check (level in ('info','success','warning','error')),
  target_email   text,
  is_read        boolean not null default false,
  created_at     timestamptz not null default now()
);

-- 1.17 Publishing schedule (view helper table of pending items) -------
--      Kept as a real table so the admin "Publishing Schedule" screen
--      has an auditable record of every automatic publication.
create table if not exists public.publishing_log (
  id            uuid primary key default gen_random_uuid(),
  entity_type   text not null,
  entity_id     uuid not null,
  scheduled_for timestamptz,
  published_at  timestamptz not null default now(),
  method        text not null default 'worker' check (method in ('worker','manual','db-cron')),
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. updated_at TRIGGERS
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','groups','artists','artist_memberships','discography',
                            'releases','events','announcements','news_articles','merchandise',
                            'navigation_items','social_links','site_settings']
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. SCHEDULED PUBLISHING (database side)
--    Called by the app worker every minute AND can be scheduled with
--    pg_cron so publication never depends on a visitor.
-- ---------------------------------------------------------------------
create or replace function public.publish_due_content()
returns table (entity_type text, entity_id uuid)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with a as (
    update public.announcements
       set status = 'published',
           published_at = coalesce(published_at, scheduled_for, now())
     where status = 'scheduled'
       and scheduled_for is not null
       and scheduled_for <= now()
    returning 'announcement'::text as entity_type, announcements.id, announcements.published_at, announcements.scheduled_for
  ),
  n as (
    update public.news_articles
       set status = 'published',
           published_at = coalesce(published_at, scheduled_for, now())
     where status = 'scheduled'
       and scheduled_for is not null
       and scheduled_for <= now()
    returning 'news'::text as entity_type, news_articles.id, news_articles.published_at, news_articles.scheduled_for
  ),
  all_rows as (select * from a union all select * from n),
  logged as (
    insert into public.publishing_log (entity_type, entity_id, scheduled_for, published_at, method)
    select all_rows.entity_type, all_rows.id, all_rows.scheduled_for, all_rows.published_at, 'db-cron'
    from all_rows
    returning publishing_log.entity_type, publishing_log.entity_id
  )
  select logged.entity_type, logged.entity_id from logged;
end;
$$;

revoke all on function public.publish_due_content() from public;
grant execute on function public.publish_due_content() to service_role;

-- Optional: enable pg_cron so publication happens even if the app worker
-- is not running. Ignored when the extension is unavailable.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('k-publish-due-content', '* * * * *', 'select public.publish_due_content();');
exception when others then
  raise notice 'pg_cron not available — the app worker handles scheduling (%).', sqlerrm;
end $$;

-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.groups              enable row level security;
alter table public.artists             enable row level security;
alter table public.artist_memberships  enable row level security;
alter table public.discography         enable row level security;
alter table public.releases            enable row level security;
alter table public.events              enable row level security;
alter table public.announcements       enable row level security;
alter table public.news_articles       enable row level security;
alter table public.merchandise         enable row level security;
alter table public.site_settings       enable row level security;
alter table public.navigation_items    enable row level security;
alter table public.social_links        enable row level security;
alter table public.media_assets        enable row level security;
alter table public.activity_logs       enable row level security;
alter table public.notifications       enable row level security;
alter table public.publishing_log      enable row level security;

-- Public read of published content ------------------------------------
drop policy if exists "public read published groups" on public.groups;
create policy "public read published groups" on public.groups
  for select using (is_published or public.is_admin());

drop policy if exists "public read published artists" on public.artists;
create policy "public read published artists" on public.artists
  for select using (is_published or public.is_admin());

drop policy if exists "public read memberships" on public.artist_memberships;
create policy "public read memberships" on public.artist_memberships
  for select using (true);

drop policy if exists "public read published discography" on public.discography;
create policy "public read published discography" on public.discography
  for select using (is_published or public.is_admin());

drop policy if exists "public read published releases" on public.releases;
create policy "public read published releases" on public.releases
  for select using (is_published or public.is_admin());

drop policy if exists "public read published events" on public.events;
create policy "public read published events" on public.events
  for select using (is_published or public.is_admin());

drop policy if exists "public read published announcements" on public.announcements;
create policy "public read published announcements" on public.announcements
  for select using (status = 'published' or public.is_admin());

drop policy if exists "public read published news" on public.news_articles;
create policy "public read published news" on public.news_articles
  for select using (status = 'published' or public.is_admin());

drop policy if exists "public read published merchandise" on public.merchandise;
create policy "public read published merchandise" on public.merchandise
  for select using (is_published or public.is_admin());

drop policy if exists "public read settings" on public.site_settings;
create policy "public read settings" on public.site_settings
  for select using (true);

drop policy if exists "public read navigation" on public.navigation_items;
create policy "public read navigation" on public.navigation_items
  for select using (is_visible or public.is_admin());

drop policy if exists "public read socials" on public.social_links;
create policy "public read socials" on public.social_links
  for select using (is_visible or public.is_admin());

drop policy if exists "public read media" on public.media_assets;
create policy "public read media" on public.media_assets
  for select using (true);

-- Profiles: a user sees their own row, the admin sees all ---------------
drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Administrator full access (single authorized email) -------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','groups','artists','artist_memberships','discography',
                            'releases','events','announcements','news_articles','merchandise',
                            'site_settings','navigation_items','social_links','media_assets',
                            'activity_logs','notifications','publishing_log']
  loop
    execute format('drop policy if exists "admin all" on public.%I', t);
    execute format('create policy "admin all" on public.%I for all
                    using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 5. STORAGE BUCKETS
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('official-brand-assets','official-brand-assets', true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('artist-profiles',      'artist-profiles',       true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('artist-galleries',     'artist-galleries',      true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('group-profiles',       'group-profiles',        true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('group-galleries',      'group-galleries',       true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('album-artworks',       'album-artworks',        true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('release-media',        'release-media',         true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('announcement-images',  'announcement-images',   true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('news-images',          'news-images',           true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('event-posters',        'event-posters',         true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('merchandise-images',   'merchandise-images',    true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('user-avatars',         'user-avatars',          true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage policies -----------------------------------------------------
drop policy if exists "k media public read" on storage.objects;
create policy "k media public read" on storage.objects
  for select using (
    bucket_id in ('official-brand-assets','artist-profiles','artist-galleries','group-profiles',
                  'group-galleries','album-artworks','release-media','announcement-images',
                  'news-images','event-posters','merchandise-images','user-avatars')
  );

drop policy if exists "k media admin insert" on storage.objects;
create policy "k media admin insert" on storage.objects
  for insert to authenticated
  with check (
    public.is_admin() and bucket_id in ('official-brand-assets','artist-profiles','artist-galleries',
      'group-profiles','group-galleries','album-artworks','release-media','announcement-images',
      'news-images','event-posters','merchandise-images','user-avatars')
  );

drop policy if exists "k media admin update" on storage.objects;
create policy "k media admin update" on storage.objects
  for update to authenticated
  using (public.is_admin() and bucket_id in ('official-brand-assets','artist-profiles','artist-galleries',
      'group-profiles','group-galleries','album-artworks','release-media','announcement-images',
      'news-images','event-posters','merchandise-images','user-avatars'))
  with check (public.is_admin());

drop policy if exists "k media admin delete" on storage.objects;
create policy "k media admin delete" on storage.objects
  for delete to authenticated
  using (public.is_admin() and bucket_id in ('official-brand-assets','artist-profiles','artist-galleries',
      'group-profiles','group-galleries','album-artworks','release-media','announcement-images',
      'news-images','event-posters','merchandise-images','user-avatars'));

-- ---------------------------------------------------------------------
-- 6. DEFAULT SETTINGS (editable in the admin dashboard)
-- ---------------------------------------------------------------------
insert into public.site_settings (key, value) values
  ('official', '{
     "company": "K Entertainment",
     "tagline": "Official company website",
     "hero_eyebrow": "K Entertainment",
     "hero_title": "We build artists, not just releases.",
     "hero_body": "K Official is the home of K Entertainment — our artists, our groups, our discography and everything we are working on next.",
     "about_title": "About K Entertainment",
     "about_body": "K Entertainment is a Manila-based entertainment company representing recording artists and groups. We produce music, stage live activities and publish every official update through K— Updates.",
     "contact_email": "nacorshan@gmail.com",
     "contact_note": "For partnerships, press and artist enquiries.",
     "merch_note": "Official merchandise is released in limited runs. Availability is announced first on K— Updates.",
     "show_updates_feed": true
   }'::jsonb),
  ('updates', '{
     "company": "K— Updates",
     "tagline": "Official news platform",
     "hero_eyebrow": "Official newsroom",
     "hero_title": "Everything K Entertainment announces, in one place.",
     "hero_body": "Announcements, artist and group updates, releases, events and official notices — published by K Entertainment.",
     "contact_email": "nacorshan@gmail.com",
     "notices_note": "Official notices are binding communications from K Entertainment."
   }'::jsonb)
on conflict (key) do nothing;

insert into public.social_links (site, platform, label, url, sort_order) values
  ('both','x','X','https://x.com/',1),
  ('both','instagram','Instagram','https://instagram.com/',2),
  ('both','youtube','YouTube','https://youtube.com/',3)
on conflict do nothing;
