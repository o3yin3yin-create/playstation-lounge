-- ====================================================================
-- Clash Lounge - lock down the Supabase tables
--
-- Run this in the Supabase SQL Editor ONLY AFTER you have set
-- SUPABASE_SERVICE_ROLE_KEY on the host (Vercel).
--
-- Why: supabase-setup.sql created "for all using (true)" policies, which let
-- anyone holding the publishable/anon key read and write every table. The app
-- server uses the service role key, which bypasses RLS, so it keeps working
-- with no policies at all.
-- ====================================================================

alter table public.lounge_store enable row level security;
alter table public.lounge_backups enable row level security;
alter table public.lounge_archives enable row level security;

-- Remove every existing policy on these tables, including the old permissive ones.
do $$
declare p record;
begin
  for p in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('lounge_store', 'lounge_backups', 'lounge_archives')
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- No new policies on purpose: with RLS enabled and zero policies, the anon and
-- authenticated roles can neither read nor write. Only the service role can.
revoke all on table public.lounge_store from anon, authenticated;
revoke all on table public.lounge_backups from anon, authenticated;
revoke all on table public.lounge_archives from anon, authenticated;

-- Table privileges are separate from RLS. The service role bypasses RLS, but it
-- still needs GRANTs, and tables created by a role without Supabase's default
-- privileges arrive with none: without this the app fails with
-- "permission denied for table lounge_store".
grant all on table public.lounge_store, public.lounge_backups, public.lounge_archives to service_role;
grant usage on schema public to service_role;

-- Verification: every row below must show rls_enabled = true and 0 policies.
select c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       (select count(*) from pg_policies p
         where p.schemaname = 'public' and p.tablename = c.relname) as policy_count
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('lounge_store', 'lounge_backups', 'lounge_archives')
order by c.relname;
