-- =====================================================================
-- K OFFICIAL / K— UPDATES — READ-ONLY VERIFICATION REPORT
-- =====================================================================
-- This script makes NO changes. It is safe to run as often as you like.
-- Run it in the Supabase SQL Editor, or approve it through the AppJet
-- SQL review channel.
--
-- It reports PASS/FAIL for:
--   * the 17 required tables
--   * Row Level Security enabled on each of them
--   * the public RLS policies
--   * the is_admin() and publish_due_content() functions
--   * all 12 Storage buckets
--   * the Storage access policies
--   * the nacorshan@gmail.com administrator account
--   * whether pg_cron is available for database-side scheduling
-- =====================================================================

with
expected_tables(name) as (
  values
    ('profiles'), ('groups'), ('artists'), ('artist_memberships'),
    ('discography'), ('releases'), ('events'), ('announcements'),
    ('news_articles'), ('merchandise'), ('site_settings'), ('navigation_items'),
    ('social_links'), ('media_assets'), ('activity_logs'), ('notifications'),
    ('publishing_log')
),
expected_buckets(name) as (
  values
    ('official-brand-assets'), ('artist-profiles'), ('artist-galleries'),
    ('group-profiles'), ('group-galleries'), ('album-artworks'),
    ('release-media'), ('announcement-images'), ('news-images'),
    ('event-posters'), ('merchandise-images'), ('user-avatars')
),
present_tables as (
  select t.table_name::text as name
  from information_schema.tables t
  where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
),
rls_on as (
  select c.relname::text as name
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
),
present_buckets as (
  select b.id::text as name from storage.buckets b
),
fns as (
  select distinct p.proname::text as name
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
),
missing_tables as (
  select e.name from expected_tables e
  left join present_tables p on p.name = e.name
  where p.name is null
),
no_rls as (
  select e.name from expected_tables e
  join present_tables p on p.name = e.name
  left join rls_on r on r.name = e.name
  where r.name is null
),
missing_buckets as (
  select e.name from expected_buckets e
  left join present_buckets p on p.name = e.name
  where p.name is null
),
admin as (
  select
    count(*) as hits,
    coalesce(bool_or(u.email_confirmed_at is not null), false) as confirmed,
    coalesce(bool_or(u.encrypted_password is not null), false) as has_password,
    max(u.last_sign_in_at) as last_sign_in
  from auth.users u
  where lower(u.email) = 'nacorshan@gmail.com'
),
report as (
  select 1 as ord, 'Tables created' as check_name, '17' as expected,
         (select count(*) from expected_tables e join present_tables p on p.name = e.name)::text as actual,
         case when (select count(*) from expected_tables e join present_tables p on p.name = e.name) = 17
              then 'PASS' else 'FAIL' end as status
  union all
  select 2, 'Missing tables', 'none',
         coalesce((select string_agg(name, ', ' order by name) from missing_tables), 'none'),
         case when exists(select 1 from missing_tables) then 'FAIL' else 'PASS' end
  union all
  select 3, 'RLS enabled on all tables', '17',
         (select count(*) from expected_tables e join rls_on r on r.name = e.name)::text,
         case when (select count(*) from expected_tables e join rls_on r on r.name = e.name) = 17
              then 'PASS' else 'FAIL' end
  union all
  select 4, 'Tables missing RLS', 'none',
         coalesce((select string_agg(name, ', ' order by name) from no_rls), 'none'),
         case when exists(select 1 from no_rls) then 'FAIL' else 'PASS' end
  union all
  select 5, 'Public RLS policies', 'at least 1',
         (select count(*) from pg_policies where schemaname = 'public')::text,
         case when (select count(*) from pg_policies where schemaname = 'public') > 0
              then 'PASS' else 'FAIL' end
  union all
  select 6, 'is_admin() function', 'present',
         case when exists(select 1 from fns where name = 'is_admin') then 'present' else 'missing' end,
         case when exists(select 1 from fns where name = 'is_admin') then 'PASS' else 'FAIL' end
  union all
  select 7, 'publish_due_content() function', 'present',
         case when exists(select 1 from fns where name = 'publish_due_content') then 'present' else 'missing' end,
         case when exists(select 1 from fns where name = 'publish_due_content') then 'PASS' else 'FAIL' end
  union all
  select 8, 'Storage buckets present', '12',
         (select count(*) from expected_buckets e join present_buckets p on p.name = e.name)::text,
         case when (select count(*) from expected_buckets e join present_buckets p on p.name = e.name) = 12
              then 'PASS' else 'FAIL' end
  union all
  select 9, 'Missing buckets', 'none',
         coalesce((select string_agg(name, ', ' order by name) from missing_buckets), 'none'),
         case when exists(select 1 from missing_buckets) then 'FAIL' else 'PASS' end
  union all
  select 10, 'Storage access policies', 'at least 4',
         (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'k media%')::text,
         case when (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'k media%') >= 4
              then 'PASS' else 'FAIL' end
  union all
  select 11, 'Admin user nacorshan@gmail.com', 'exists',
         case when (select hits from admin) > 0 then 'exists' else 'missing' end,
         case when (select hits from admin) > 0 then 'PASS' else 'FAIL' end
  union all
  select 12, 'Admin email confirmed', 'true',
         (select confirmed::text from admin),
         case when (select confirmed from admin) then 'PASS' else 'FAIL' end
  union all
  select 13, 'Admin password set', 'true',
         (select has_password::text from admin),
         case when (select has_password from admin) then 'PASS' else 'FAIL' end
  union all
  select 14, 'pg_cron available', 'optional',
         case when exists(select 1 from pg_extension where extname = 'pg_cron') then 'installed' else 'not installed' end,
         'INFO'
)
select ord, check_name, expected, actual, status
from report
union all
select 99, 'OVERALL', 'all PASS',
       (select count(*) filter (where status = 'PASS') from report)::text || ' of '
         || (select count(*) filter (where status in ('PASS','FAIL')) from report)::text || ' checks passed',
       case when (select bool_and(status = 'PASS') from report where status in ('PASS','FAIL'))
            then 'PASS' else 'FAIL' end
order by ord;
