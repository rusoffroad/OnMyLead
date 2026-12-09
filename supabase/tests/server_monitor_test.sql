-- Server monitor (migration 20261209100000): riders can't read its state or run its tick.
-- Each block raises an exception if a rule is broken.

do $$ begin
  if not (select relrowsecurity from pg_class where oid = 'public.server_monitor_state'::regclass) then
    raise exception 'SM1: server_monitor_state must have row level security on'; end if;
end $$;

insert into server_monitor_state (id, state) values (1, '{"alerted":true}')
  on conflict (id) do update set state = excluded.state;

-- A signed-in rider sees nothing (no policy), whatever the table grants are.
set role authenticated;
do $$ declare n int; begin
  begin
    select count(*) into n from server_monitor_state;
  exception when insufficient_privilege then n := 0;
  end;
  if n <> 0 then raise exception 'SM2: riders must not read server_monitor_state'; end if;
end $$;
reset role;

-- The tick runs as its owner with a fixed search_path (the migration revokes execute from
-- riders; this harness re-grants every function in privacy_test.sql, so check the definition).
do $$ begin
  if not (select prosecdef and proconfig is not null
          from pg_proc where oid = 'public.server_monitor_tick()'::regprocedure) then
    raise exception 'SM3: server_monitor_tick must be security definer with a fixed search_path'; end if;
end $$;

-- Without Vault/pg_net set up (as here) the tick does nothing and doesn't fail.
select server_monitor_tick();
delete from server_monitor_state;

do $$ begin raise notice 'server_monitor_test passed'; end $$;
