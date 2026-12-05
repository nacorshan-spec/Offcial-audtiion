-- =====================================================================
-- K OFFICIAL / K— UPDATES  ::  COMPLETE READ-ONLY SCHEMA INSPECTION
-- =====================================================================
-- PURPOSE : Report exactly what exists in the shared Supabase project.
-- SAFETY  : READ-ONLY. Contains no INSERT / UPDATE / DELETE / DROP /
--           TRUNCATE / ALTER. Safe to run on a live database, safe to
--           run repeatedly, safe while the websites are serving users.
-- HOW     : Supabase Dashboard -> SQL Editor -> paste -> Run.
--           Every statement returns its own result grid.
-- OUTPUT  : Paste the grids back, or just the "GAP SUMMARY" result.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. EXPECTED vs PRESENT TABLES  (the core gap list)
-- ---------------------------------------------------------------------
with expected(name) as (
  values
    ('profiles'), ('artists'), ('groups'), ('artist_memberships'),
    ('discography'), ('releases'), ('events'), ('announcements'),
    ('news_articles'), ('merchandise'), ('site_settings'),
    ('navigation_items'), ('social_links'), ('media_assets'),
    ('activity_logs'), ('notifications'), ('publishing_log')
)
select
  e.name                                              as table_name,
  case when c.oid is null then 'MISSING' else 'PRESENT' end as status,
  coalesce(c.relrowsecurity, false)                   as rls_enabled,
  case when c.oid is null then null
       else (select count(*) from pg_attribute a
             where a.attrelid = c.oid and a.attnum > 0
               and not a.attisdropped) end            as column_count
from expected e
left join pg_class c
       on c.relname = e.name
      and c.relkind = 'r'
      and c.relnamespace = 'public'::regnamespace
order by (case when c.oid is null then 0 else 1 end), e.name;

-- Expected: 17 rows, all PRESENT, all rls_enabled = true.


-- ---------------------------------------------------------------------
-- 2. GAP SUMMARY  (one row — the fastest read)
-- ---------------------------------------------------------------------
with expected(name) as (
  values
    ('profiles'), ('artists'), ('groups'), ('artist_memberships'),
    ('discography'), ('releases'), ('events'), ('announcements'),
    ('news_articles'), ('merchandise'), ('site_settings'),
    ('navigation_items'), ('social_links'), ('media_assets'),
    ('activity_logs'), ('notifications'), ('publishing_log')
),
missing_tables as (
  select e.name from expected e
  left join pg_class c
         on c.relname = e.name and c.relkind = 'r'
        and c.relnamespace = 'public'::regnamespace
  where c.oid is null
),
expected_buckets(id) as (
  values
    ('official-brand-assets'), ('artist-profiles'), ('artist-galleries'),
    ('group-profiles'), ('group-galleries'), ('album-artworks'),
    ('release-media'), ('announcement-images'), ('news-images'),
    ('event-posters'), ('merchandise-images'), ('user-avatars')
),
missing_buckets as (
  select e.id from expected_buckets e
  left join storage.buckets b on b.id = e.id
  where b.id is null
)
select
  (select count(*) from pg_class c
    where c.relkind='r' and c.relnamespace='public'::regnamespace) as public_tables_present,
  (select count(*) from missing_tables)                            as tables_missing,
  (select coalesce(string_agg(name, ', ' order by name), 'none') from missing_tables) as tables_missing_names,
  (select count(*) from pg_class c
    where c.relkind='r' and c.relnamespace='public'::regnamespace
      and c.relrowsecurity)                                        as tables_with_rls,
  (select count(*) from pg_policies where schemaname='public')      as public_policies,
  (select count(*) from storage.buckets)                            as buckets_present,
  (select count(*) from missing_buckets)                            as buckets_missing,
  (select coalesce(string_agg(id, ', ' order by id), 'none') from missing_buckets) as buckets_missing_names,
  (select count(*) from pg_policies where schemaname='storage')     as storage_policies,
  (select count(*) from auth.users where lower(email)='nacorshan@gmail.com') as admin_auth_rows,
  (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in
      ('is_admin','admin_email','publish_due_content','touch_updated_at')) as expected_functions_present,
  (select count(*) from pg_extension where extname='pg_cron')       as pg_cron_installed;


-- ---------------------------------------------------------------------
-- 3. RLS COVERAGE  (any table without RLS is a security gap)
-- ---------------------------------------------------------------------
select
  c.relname                              as table_name,
  c.relrowsecurity                       as rls_enabled,
  c.relforcerowsecurity                  as rls_forced,
  (select count(*) from pg_policies p
    where p.schemaname='public' and p.tablename=c.relname) as policy_count
from pg_class c
where c.relkind='r' and c.relnamespace='public'::regnamespace
order by c.relrowsecurity asc, c.relname;

-- Expected: every row rls_enabled = true, policy_count >= 1.


-- ---------------------------------------------------------------------
-- 4. COLUMNS  (per table, in definition order)
-- ---------------------------------------------------------------------
select
  table_name, ordinal_position, column_name, data_type,
  is_nullable, column_default
from information_schema.columns
where table_schema='public'
order by table_name, ordinal_position;


-- ---------------------------------------------------------------------
-- 5. INDEXES
-- ---------------------------------------------------------------------
select tablename, indexname, indexdef
from pg_indexes
where schemaname='public'
order by tablename, indexname;


-- ---------------------------------------------------------------------
-- 6. TRIGGERS
-- ---------------------------------------------------------------------
select
  t.event_object_table  as table_name,
  t.trigger_name,
  t.action_timing,
  t.event_manipulation,
  p.proname             as function_name
from information_schema.triggers t
left join pg_proc p on p.oid = (
  select tgfoid from pg_trigger
  where tgname = t.trigger_name
    and tgrelid = (t.event_object_table)::regclass
  limit 1
)
where t.trigger_schema='public'
order by t.event_object_table, t.trigger_name, t.event_manipulation;

-- Expected: touch_updated_at triggers on the content tables.


-- ---------------------------------------------------------------------
-- 7. RLS POLICIES  (public schema)
-- ---------------------------------------------------------------------
select
  tablename, policyname, cmd, roles,
  qual       as using_expression,
  with_check as check_expression
from pg_policies
where schemaname='public'
order by tablename, policyname;


-- ---------------------------------------------------------------------
-- 8. FUNCTIONS  (expected vs present)
-- ---------------------------------------------------------------------
with expected(name) as (
  values ('is_admin'), ('admin_email'), ('publish_due_content'), ('touch_updated_at')
)
select
  e.name as function_name,
  case when p.oid is null then 'MISSING' else 'PRESENT' end as status,
  case when p.oid is null then null
       else pg_get_function_identity_arguments(p.oid) end   as arguments,
  case when p.oid is null then null
       else p.prosecdef end                                 as security_definer
from expected e
left join pg_proc p
       on p.proname = e.name
      and p.pronamespace = 'public'::regnamespace
order by (case when p.oid is null then 0 else 1 end), e.name;


-- ---------------------------------------------------------------------
-- 9. EXTENSIONS
-- ---------------------------------------------------------------------
select extname, extversion from pg_extension order by extname;


-- ---------------------------------------------------------------------
-- 10. STORAGE BUCKETS  (expected vs present, with settings)
-- ---------------------------------------------------------------------
with expected(id, should_be_public) as (
  values
    ('official-brand-assets', true),
    ('artist-profiles',       true),
    ('artist-galleries',      true),
    ('group-profiles',        true),
    ('group-galleries',       true),
    ('album-artworks',        true),
    ('release-media',         true),
    ('announcement-images',   true),
    ('news-images',           true),
    ('event-posters',         true),
    ('merchandise-images',    true),
    ('user-avatars',          true)
)
select
  e.id                                        as bucket_id,
  case when b.id is null then 'MISSING' else 'PRESENT' end as status,
  b.public                                    as is_public,
  b.file_size_limit,
  b.allowed_mime_types
from expected e
left join storage.buckets b on b.id = e.id
order by (case when b.id is null then 0 else 1 end), e.id;

-- Expected: 12 rows, all PRESENT, is_public = true,
--           file_size_limit = 10485760,
--           allowed_mime_types = jpeg/png/webp.


-- ---------------------------------------------------------------------
-- 11. STORAGE POLICIES
-- ---------------------------------------------------------------------
select policyname, cmd, roles, qual as using_expression
from pg_policies
where schemaname='storage'
order by policyname;

-- Expected: read (public select), write (admin insert),
--           update (admin), delete (admin).


-- ---------------------------------------------------------------------
-- 12. ADMIN ACCOUNT  (nacorshan@gmail.com only)
-- ---------------------------------------------------------------------
select
  count(*)                                              as matching_rows,
  coalesce(bool_or(u.email_confirmed_at is not null), false) as email_confirmed,
  coalesce(bool_or(u.encrypted_password is not null), false) as has_password,
  max(u.created_at)                                     as created_at,
  max(u.last_sign_in_at)                                as last_sign_in_at
from auth.users u
where lower(u.email) = 'nacorshan@gmail.com';

-- If matching_rows = 0 the Auth user does not exist and CANNOT be
-- created by SQL — use Dashboard -> Authentication -> Add user, or the
-- app's server-side Admin API once it is running.


-- ---------------------------------------------------------------------
-- 13. ADMIN PROFILE + ROLE  (only runs if profiles exists)
-- ---------------------------------------------------------------------
select p.id, p.email, p.role, p.display_name, p.created_at
from public.profiles p
where lower(p.email) = 'nacorshan@gmail.com';

-- Expected: exactly 1 row with role = 'admin'.


-- ---------------------------------------------------------------------
-- 14. ROW COUNTS  (baseline — proves existing data is preserved)
-- ---------------------------------------------------------------------
select
  t.table_name,
  (xpath('/row/cnt/text()',
    query_to_xml(
      format('select count(*) as cnt from public.%I', t.table_name),
      false, true, ''
    )
  ))[1]::text::bigint as exact_rows
from information_schema.tables t
where t.table_schema='public' and t.table_type='BASE TABLE'
order by t.table_name;

-- Record these numbers BEFORE the migration. Run again after and
-- compare: they must be equal or greater. Never smaller.
