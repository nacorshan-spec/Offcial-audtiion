-- =====================================================================
-- K-GLOBAL AUDITION — shared schema
-- Idempotent and additive. Safe to run more than once.
-- No DROP TABLE / TRUNCATE / DELETE of application data.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Helper: the single authorized administrator (case-insensitive)
-- ---------------------------------------------------------------------
create or replace function public.kga_is_admin_email(candidate text)
returns boolean
language sql
immutable
as $$
  select lower(btrim(coalesce(candidate, ''))) = 'yaizenowu@gmail.com'
$$;

-- ---------------------------------------------------------------------
-- 2. Agencies (entertainment divisions listed on the directory)
-- ---------------------------------------------------------------------
create table if not exists public.agencies (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  logo_url    text,
  description text,
  country     text,
  website     text,
  featured    boolean not null default false,
  status      text not null default 'published' check (status in ('draft', 'published')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. Auditions
-- ---------------------------------------------------------------------
create table if not exists public.auditions (
  id                      uuid primary key default gen_random_uuid(),
  slug                    text not null unique,
  title                   text not null,
  agency_id               uuid references public.agencies(id) on delete set null,
  agency_name             text,
  description             text,
  cover_image_url         text,
  category                text not null default 'vocal'
                            check (category in ('vocal','dance','rap','acting','modeling','songwriting','production','other')),
  country                 text,
  city                    text,
  mode                    text not null default 'online' check (mode in ('online','offline','hybrid')),
  opens_at                date,
  deadline                date,
  age_min                 integer,
  age_max                 integer,
  gender_requirement      text,
  nationality_requirement text,
  required_documents      text,
  instructions            text,
  status                  text not null default 'draft' check (status in ('draft','published','archived')),
  featured                boolean not null default false,
  views                   integer not null default 0,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. Profiles (one row per auth user, role decided by trigger)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text not null,
  full_name     text,
  role          text not null default 'applicant' check (role in ('applicant','admin')),
  phone         text,
  country       text,
  city          text,
  date_of_birth date,
  nationality   text,
  gender        text,
  avatar_url    text,
  bio           text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists profiles_email_lower_key on public.profiles (lower(email));

-- ---------------------------------------------------------------------
-- 5. Applications
-- ---------------------------------------------------------------------
create table if not exists public.applications (
  id                uuid primary key default gen_random_uuid(),
  audition_id       uuid not null references public.auditions(id) on delete cascade,
  applicant_id      uuid not null references public.profiles(id) on delete cascade,
  applicant_email   text,
  full_name         text not null,
  date_of_birth     date,
  nationality       text,
  gender            text,
  email             text not null,
  phone             text,
  country           text,
  city              text,
  category          text,
  introduction      text,
  experience        text,
  profile_photo_url text,
  audition_video_url text,
  extra_files       jsonb not null default '[]'::jsonb,
  status            text not null default 'submitted'
                      check (status in ('submitted','under_review','shortlisted','accepted','rejected')),
  internal_note     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (audition_id, applicant_id)
);

create index if not exists applications_applicant_idx on public.applications (applicant_id);
create index if not exists applications_audition_idx  on public.applications (audition_id);
create index if not exists applications_status_idx    on public.applications (status);

-- ---------------------------------------------------------------------
-- 6. Private reviewer notes
-- ---------------------------------------------------------------------
create table if not exists public.application_notes (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  author_email   text,
  note           text not null,
  created_at     timestamptz not null default now()
);

create index if not exists application_notes_app_idx on public.application_notes (application_id);

-- ---------------------------------------------------------------------
-- 7. Announcements
-- ---------------------------------------------------------------------
create table if not exists public.announcements (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique,
  title           text not null,
  category        text not null default 'notice',
  excerpt         text,
  content         text,
  cover_image_url text,
  featured        boolean not null default false,
  status          text not null default 'draft' check (status in ('draft','scheduled','published','archived')),
  scheduled_for   timestamptz,
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists announcements_status_idx on public.announcements (status, published_at desc);

-- ---------------------------------------------------------------------
-- 8. Editable website settings (key → jsonb document)
-- ---------------------------------------------------------------------
create table if not exists public.website_settings (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 9. updated_at maintenance
-- ---------------------------------------------------------------------
create or replace function public.kga_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['agencies','auditions','profiles','applications','announcements','website_settings']
  loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.kga_touch_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 10. Automatic role assignment — server/DB side only
-- ---------------------------------------------------------------------
create or replace function public.kga_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  assigned text;
begin
  assigned := case when public.kga_is_admin_email(new.email) then 'admin' else 'applicant' end;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    assigned
  )
  on conflict (id) do update
    set email = excluded.email,
        role  = case when public.kga_is_admin_email(excluded.email) then 'admin' else public.profiles.role end,
        updated_at = now();

  return new;
end $$;

drop trigger if exists kga_on_auth_user_created on auth.users;
create trigger kga_on_auth_user_created
  after insert on auth.users
  for each row execute function public.kga_handle_new_user();

-- Block self-promotion: an authenticated user can never change their own role,
-- and the admin role can only ever belong to the authorized address.
create or replace function public.kga_guard_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    if new.role = 'admin' and not public.kga_is_admin_email(new.email) then
      raise exception 'Only the authorized administrator may hold the admin role';
    end if;
    if auth.uid() is not null and auth.uid() = old.id then
      raise exception 'Role cannot be changed from the client';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists kga_profiles_guard_role on public.profiles;
create trigger kga_profiles_guard_role
  before update on public.profiles
  for each row execute function public.kga_guard_role();

-- ---------------------------------------------------------------------
-- 11. Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.auditions          enable row level security;
alter table public.agencies           enable row level security;
alter table public.applications       enable row level security;
alter table public.application_notes  enable row level security;
alter table public.announcements      enable row level security;
alter table public.website_settings   enable row level security;

-- profiles: read own; admin reads all; update own non-role fields
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.kga_is_admin_email(auth.jwt() ->> 'email'));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.kga_is_admin_email(auth.jwt() ->> 'email'))
  with check (id = auth.uid() or public.kga_is_admin_email(auth.jwt() ->> 'email'));

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (id = auth.uid() or public.kga_is_admin_email(auth.jwt() ->> 'email'));

-- auditions: anyone may read published; admin full access
drop policy if exists auditions_read_published on public.auditions;
create policy auditions_read_published on public.auditions
  for select to anon, authenticated
  using (status = 'published' or public.kga_is_admin_email(auth.jwt() ->> 'email'));

drop policy if exists auditions_admin_write on public.auditions;
create policy auditions_admin_write on public.auditions
  for all to authenticated
  using (public.kga_is_admin_email(auth.jwt() ->> 'email'))
  with check (public.kga_is_admin_email(auth.jwt() ->> 'email'));

-- agencies
drop policy if exists agencies_read_published on public.agencies;
create policy agencies_read_published on public.agencies
  for select to anon, authenticated
  using (status = 'published' or public.kga_is_admin_email(auth.jwt() ->> 'email'));

drop policy if exists agencies_admin_write on public.agencies;
create policy agencies_admin_write on public.agencies
  for all to authenticated
  using (public.kga_is_admin_email(auth.jwt() ->> 'email'))
  with check (public.kga_is_admin_email(auth.jwt() ->> 'email'));

-- announcements: published and already released, or admin
drop policy if exists announcements_read_published on public.announcements;
create policy announcements_read_published on public.announcements
  for select to anon, authenticated
  using (
    (status = 'published' and coalesce(published_at, created_at) <= now())
    or public.kga_is_admin_email(auth.jwt() ->> 'email')
  );

drop policy if exists announcements_admin_write on public.announcements;
create policy announcements_admin_write on public.announcements
  for all to authenticated
  using (public.kga_is_admin_email(auth.jwt() ->> 'email'))
  with check (public.kga_is_admin_email(auth.jwt() ->> 'email'));

-- applications: applicant sees only their own; admin sees all
drop policy if exists applications_select_own on public.applications;
create policy applications_select_own on public.applications
  for select to authenticated
  using (applicant_id = auth.uid() or public.kga_is_admin_email(auth.jwt() ->> 'email'));

drop policy if exists applications_insert_own on public.applications;
create policy applications_insert_own on public.applications
  for insert to authenticated
  with check (applicant_id = auth.uid());

drop policy if exists applications_admin_update on public.applications;
create policy applications_admin_update on public.applications
  for update to authenticated
  using (public.kga_is_admin_email(auth.jwt() ->> 'email'))
  with check (public.kga_is_admin_email(auth.jwt() ->> 'email'));

drop policy if exists applications_admin_delete on public.applications;
create policy applications_admin_delete on public.applications
  for delete to authenticated
  using (public.kga_is_admin_email(auth.jwt() ->> 'email'));

-- reviewer notes: admin only
drop policy if exists application_notes_admin on public.application_notes;
create policy application_notes_admin on public.application_notes
  for all to authenticated
  using (public.kga_is_admin_email(auth.jwt() ->> 'email'))
  with check (public.kga_is_admin_email(auth.jwt() ->> 'email'));

-- settings: world readable, admin writable
drop policy if exists settings_read_all on public.website_settings;
create policy settings_read_all on public.website_settings
  for select to anon, authenticated using (true);

drop policy if exists settings_admin_write on public.website_settings;
create policy settings_admin_write on public.website_settings
  for all to authenticated
  using (public.kga_is_admin_email(auth.jwt() ->> 'email'))
  with check (public.kga_is_admin_email(auth.jwt() ->> 'email'));

-- ---------------------------------------------------------------------
-- 12. Grants (RLS still applies)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.auditions, public.agencies, public.announcements, public.website_settings to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.applications to authenticated;
grant select, insert, update on public.application_notes to authenticated;
grant select, insert, update, delete on public.auditions, public.agencies, public.announcements, public.website_settings to authenticated;

-- ---------------------------------------------------------------------
-- 13. Storage buckets
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
  ('audition-covers',    'audition-covers',    true),
  ('agency-logos',       'agency-logos',       true),
  ('announcement-images','announcement-images',true),
  ('profile-photos',     'profile-photos',     true),
  ('application-files',  'application-files',  false)
on conflict (id) do nothing;

-- Public media is readable by everyone; only the service role writes.
drop policy if exists kga_public_media_read on storage.objects;
create policy kga_public_media_read on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('audition-covers','agency-logos','announcement-images','profile-photos'));

drop policy if exists kga_admin_media_write on storage.objects;
create policy kga_admin_media_write on storage.objects
  for all to authenticated
  using (
    bucket_id in ('audition-covers','agency-logos','announcement-images','profile-photos','application-files')
    and public.kga_is_admin_email(auth.jwt() ->> 'email')
  )
  with check (
    bucket_id in ('audition-covers','agency-logos','announcement-images','profile-photos','application-files')
    and public.kga_is_admin_email(auth.jwt() ->> 'email')
  );

-- Applicants may read and upload only inside their own private folder.
drop policy if exists kga_applicant_files_read on storage.objects;
create policy kga_applicant_files_read on storage.objects
  for select to authenticated
  using (bucket_id = 'application-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists kga_applicant_files_insert on storage.objects;
create policy kga_applicant_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'application-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- 14. Seed content (idempotent, editable in the admin dashboard)
-- ---------------------------------------------------------------------
insert into public.agencies (slug, name, description, country, featured, status) values
  ('vocal-division', 'K-GLOBAL Vocal Division',
   'Our in-house vocal roster team runs pop, R&B and ballad evaluations for every global intake.', 'South Korea', true, 'published'),
  ('dance-division', 'K-GLOBAL Dance Division',
   'Performance team assessing choreography, freestyle and stage presence across all formats.', 'South Korea', true, 'published'),
  ('acting-division', 'K-GLOBAL Acting Division',
   'Screen and stage casting unit for drama, film and commercial projects.', 'South Korea', false, 'published'),
  ('creative-division', 'K-GLOBAL Creative Division',
   'Songwriting, production and visual direction scouting for original talent.', 'South Korea', false, 'published')
on conflict (slug) do nothing;

insert into public.auditions
  (slug, title, agency_id, agency_name, description, category, country, city, mode,
   opens_at, deadline, age_min, age_max, gender_requirement, nationality_requirement,
   required_documents, instructions, status, featured)
values
  ('2026-global-vocal-audition', '2026 Global Vocal Audition',
   (select id from public.agencies where slug = 'vocal-division'), 'K-GLOBAL Vocal Division',
   'A worldwide search for distinctive voices. Submit two contrasting vocal takes — one a cappella and one with backing — and tell us who you are as an artist.',
   'vocal', 'Online', 'Worldwide', 'online', current_date - 10, current_date + 45, 14, 26, 'Any', 'Open to all nationalities',
   'One government-issued ID or passport scan. Two video links or uploads.',
   'Film in landscape, one continuous take per song, no vocal processing or pitch correction.',
   'published', true),
  ('seoul-performance-camp', 'Seoul Performance Camp',
   (select id from public.agencies where slug = 'dance-division'), 'K-GLOBAL Dance Division',
   'A three-day in-person performance camp in Seoul with our choreography team, ending in a filmed showcase for selected participants.',
   'dance', 'South Korea', 'Seoul', 'offline', current_date - 5, current_date + 30, 15, 25, 'Any', 'Visa or travel eligibility required',
   'Passport scan and a 60-second dance video.',
   'Prepare two pieces: one choreographed, one freestyle. Bring your own music file on USB.',
   'published', true),
  ('global-rap-cypher', 'Global Rap Cypher 2026',
   (select id from public.agencies where slug = 'vocal-division'), 'K-GLOBAL Vocal Division',
   'An open cypher for rappers and lyricists. We are listening for flow, storytelling and originality in any language.',
   'rap', 'Online', 'Worldwide', 'online', current_date - 2, current_date + 21, 15, 28, 'Any', 'Open to all nationalities',
   'One ID document and an original verse video (maximum 90 seconds).',
   'Original lyrics only. Instrumentals must be royalty-free or self-produced.',
   'published', false),
  ('screen-acting-search', 'Screen Acting Search — Asia',
   (select id from public.agencies where slug = 'acting-division'), 'K-GLOBAL Acting Division',
   'A casting search for screen actors based in Asia. Submit a monologue and a short improvisation for our drama and film slate.',
   'acting', 'Online', 'Asia', 'hybrid', current_date - 20, current_date + 12, 16, 35, 'Any', 'Residents of Asian countries',
   'ID scan, headshot and a two-minute monologue.',
   'Perform in the language you are most fluent in. Subtitles are welcome but not required.',
   'published', false),
  ('editorial-model-call', 'Editorial Model Call — Autumn',
   (select id from public.agencies where slug = 'creative-division'), 'K-GLOBAL Creative Division',
   'A call for editorial and campaign faces. We are looking for presence, versatility and comfort in front of a camera.',
   'modeling', 'Online', 'Worldwide', 'online', current_date - 30, current_date - 2, 16, 32, 'Any', 'Open to all nationalities',
   'Three unedited photos (no filters) and your measurements.',
   'Natural light, plain background, no heavy makeup.',
   'published', false),
  ('songwriter-lab', 'Songwriter Lab — Open Submissions',
   (select id from public.agencies where slug = 'creative-division'), 'K-GLOBAL Creative Division',
   'Submit an original song for consideration in our next writing camp. Demos of any production quality are accepted.',
   'songwriting', 'Online', 'Worldwide', 'online', current_date - 1, current_date + 60, 16, 40, 'Any', 'Open to all nationalities',
   'Lyric sheet and one demo recording.',
   'You must own the rights to everything you submit.',
   'published', true)
on conflict (slug) do nothing;

insert into public.announcements (slug, title, category, excerpt, content, featured, status, published_at) values
  ('k-global-audition-launch', 'K-GLOBAL AUDITION opens its first worldwide intake',
   'notice',
   'Applications are now open across vocal, dance, rap, acting and songwriting categories.',
   'K-GLOBAL AUDITION is an independent international audition platform. Our first worldwide intake is now open. Create an account, complete your profile and apply to any open audition — every submission is reviewed by our evaluation team.',
   true, 'published', now() - interval '3 days'),
  ('how-to-record-your-audition-video', 'How to record an audition video that gets reviewed twice',
   'guide',
   'Framing, lighting and audio matter more than expensive equipment.',
   'Film in landscape with a stable camera. Use a plain background and one soft light source in front of you, never behind. Record audio close to the source and avoid heavy processing. Keep each take continuous — edits make a submission hard to evaluate.',
   false, 'published', now() - interval '2 days'),
  ('application-review-timeline', 'What happens after you submit',
   'notice',
   'Every application moves through four review stages, and you can track yours in your dashboard.',
   'After submission your application is marked Submitted. Our team then moves it to Under Review, and strong submissions are Shortlisted before a final decision of Accepted or Rejected. Status changes appear in your applicant dashboard, so there is no need to email us for an update.',
   false, 'published', now() - interval '1 day')
on conflict (slug) do nothing;

insert into public.website_settings (key, value) values
  ('brand', '{"name":"K-GLOBAL AUDITION","mark":"K","tagline":"Global talent discovery"}'::jsonb),
  ('hero', '{"eyebrow":"2026 Worldwide Intake","headline":"YOUR TALENT. YOUR MOMENT. YOUR GLOBAL STAGE.","subtitle":"Discover opportunities, showcase your talent, and take your first step toward the global entertainment industry.","primary_cta":"Explore Auditions","secondary_cta":"Apply Now"}'::jsonb),
  ('about', '{"title":"An independent stage for global talent","body":"K-GLOBAL AUDITION connects emerging performers with evaluation teams across vocal, dance, rap, acting, modelling and songwriting. We are an independent platform: we do not claim affiliation with any entertainment company, and every listing on this site is published by our own team.","bullets":["Open worldwide intakes with transparent deadlines","A single application record you can track end to end","Private submissions reviewed only by our evaluation team","Original branding built for a global audience"]}'::jsonb),
  ('faq', '[{"q":"Does applying cost anything?","a":"No. Creating an account and applying to any audition on K-GLOBAL AUDITION is free."},{"q":"Can I apply to more than one audition?","a":"Yes. You can hold one application per audition. Duplicate applications to the same audition are blocked automatically."},{"q":"Who can see my videos and documents?","a":"Only you and our authorized evaluation team. Files are stored in a private bucket and served through short-lived signed links."},{"q":"What happens if I miss a deadline?","a":"Auditions close automatically at their deadline. Expired auditions remain visible for reference but no longer accept applications."},{"q":"Do I need professional equipment?","a":"No. A phone camera, natural light and clear audio are enough. See our recording guide in Announcements."},{"q":"How do I know my application status?","a":"Your applicant dashboard shows Submitted, Under Review, Shortlisted, Accepted or Rejected, updated by our team."}]'::jsonb),
  ('contact', '{"email":"auditions@k-global-audition.com","hours":"Monday to Friday, 10:00–18:00 (GMT+9)","address":"Seoul, South Korea","note":"We reply to applicant enquiries within three business days."}'::jsonb),
  ('stats', '[{"label":"Open auditions","value":"6"},{"label":"Categories","value":"8"},{"label":"Countries reached","value":"40+"},{"label":"Review stages","value":"4"}]'::jsonb)
on conflict (key) do nothing;
