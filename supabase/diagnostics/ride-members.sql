-- Read-only check for "new rides have no organizer row" (2026-12-19). Prints only schema facts
-- and counts, never riders' names, ids or locations: the repo and its Actions logs are public.
select 'trigger' as what, tgname as name, tgenabled::text as state, pg_get_triggerdef(oid) as detail
from pg_trigger where tgrelid in ('public.rides'::regclass, 'public.ride_members'::regclass) and not tgisinternal
union all
select 'policy', polname, polcmd::text, coalesce(pg_get_expr(polqual, polrelid), '') || ' | ' || coalesce(pg_get_expr(polwithcheck, polrelid), '')
from pg_policy where polrelid in ('public.ride_members'::regclass, 'public.rides'::regclass)
union all
select 'function', p.proname, md5(p.prosrc), left(p.prosrc, 400)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'handle_new_ride'
union all
select 'role-setting', coalesce(r.rolname, '(all)'), '', array_to_string(s.setconfig, ', ')
from pg_db_role_setting s left join pg_roles r on r.oid = s.setrole
union all
select 'rides-by-day', to_char(date_trunc('day', r.created_at), 'YYYY-MM-DD'),
  count(*)::text || ' rides',
  count(*) filter (where exists (select 1 from ride_members m where m.ride_id = r.id and m.user_id = r.organizer_id))::text || ' with organizer row; '
  || count(*) filter (where exists (select 1 from ride_members m where m.ride_id = r.id))::text || ' with any member row'
from rides r where r.created_at >= now() - interval '10 days'
group by 1, 2
union all
select 'test-ride-rows', r.invite_code, count(m.*)::text, coalesce(string_agg(m.status::text || '/' || m.role::text, ', '), '')
from rides r left join ride_members m on m.ride_id = r.id
where r.invite_code in ('SLOPE-BASKET-MARE', 'BIRCH-AXE-LADDER', 'RAINY-SIGN-PECAN')
group by r.invite_code
union all
select 'migration', version, '', '' from supabase_migrations.schema_migrations where version >= '20261207000000'
order by 1, 2;
