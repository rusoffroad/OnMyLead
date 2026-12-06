-- Duplicate accounts (20261206960000_merge_duplicate_accounts.sql): the Admin sees riders with two
-- accounts, and merging moves the extra account's Apple sign-in, complimentary Pro and badges onto
-- the account the rider keeps. Only admins can do it. Runs after admin_test.sql (as_admin_session).
-- Each block raises an exception if a rule is broken.

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000d0001', 'cam@example.com', null, '{"full_name":"Cam Twice"}'),
  ('00000000-0000-0000-0000-0000000d0002', 'x7k2@privaterelay.appleid.com', now(), '{"full_name":"cam  twice"}'),
  ('00000000-0000-0000-0000-0000000d0003', 'solo@example.com', now(), '{"full_name":"Solo Rider"}');
update profiles set display_name = 'Cam Twice' where id = '00000000-0000-0000-0000-0000000d0001';
update profiles set display_name = 'cam  twice' where id = '00000000-0000-0000-0000-0000000d0002';
update profiles set display_name = 'Solo Rider' where id = '00000000-0000-0000-0000-0000000d0003';
insert into auth.identities (user_id, provider, provider_id) values
  ('00000000-0000-0000-0000-0000000d0001', 'email', '00000000-0000-0000-0000-0000000d0001'),
  ('00000000-0000-0000-0000-0000000d0002', 'apple', '001234.apple-sub.0001');
-- The Pro and ambassador honor were given to the Apple account; the rider keeps the email one.
insert into entitlement_grants (user_id, source, note) values ('00000000-0000-0000-0000-0000000d0002', 'comp', 'Founder friend');
insert into entitlement_grants (user_id, source, ends_at, revoked_at) values
  ('00000000-0000-0000-0000-0000000d0002', 'comp', now() + interval '10 days', now());
insert into rider_badges (user_id, badge, level) values ('00000000-0000-0000-0000-0000000d0002', 'ambassador', 1);

-- Riders can't use either tool.
select as_admin_session('00000000-0000-0000-0000-0000000d0003', 'aal2');
set role authenticated;
do $$ begin
  begin perform admin_duplicate_accounts(); raise exception 'MA1: a rider must not list duplicates';
  exception when insufficient_privilege then null; end;
  begin perform admin_merge_accounts('00000000-0000-0000-0000-0000000d0002', '00000000-0000-0000-0000-0000000d0003');
    raise exception 'MA2: a rider must not merge accounts';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select as_admin_session('00000000-0000-0000-0000-00000000ad01', 'aal2');
set role authenticated;
do $$
declare g jsonb; r jsonb; acc jsonb;
begin
  -- The two Cam accounts show as one group (case and spaces ignored); Solo doesn't.
  select x into g from jsonb_array_elements(admin_duplicate_accounts()) x where x ->> 'name' ilike 'cam%';
  if g is null or jsonb_array_length(g -> 'accounts') <> 2 then raise exception 'MA3: Cam''s two accounts should be one group: %', g; end if;
  if exists (select 1 from jsonb_array_elements(admin_duplicate_accounts()) x where x ->> 'name' = 'Solo Rider') then
    raise exception 'MA4: a single account is not a duplicate'; end if;
  select a into acc from jsonb_array_elements(g -> 'accounts') a where a ->> 'id' = '00000000-0000-0000-0000-0000000d0002';
  if (acc ->> 'apple_relay')::boolean is not true or not (acc -> 'providers') ? 'apple' then
    raise exception 'MA5: the Apple account should show Apple and its relay email: %', acc; end if;

  -- Bad calls are refused.
  begin perform admin_merge_accounts('00000000-0000-0000-0000-0000000d0001', '00000000-0000-0000-0000-0000000d0001');
    raise exception 'MA6: same account twice must be refused';
  exception when raise_exception then if sqlerrm like 'MA6%' then raise; end if; end;
  begin perform admin_merge_accounts('00000000-0000-0000-0000-00000000ad01', '00000000-0000-0000-0000-0000000d0001');
    raise exception 'MA7: the admin account must not be merged away';
  exception when raise_exception then if sqlerrm like 'MA7%' then raise; end if; end;

  -- Merge the Apple account into the email account.
  r := admin_merge_accounts('00000000-0000-0000-0000-0000000d0002', '00000000-0000-0000-0000-0000000d0001');
  if (r ->> 'sign_ins')::int <> 1 or (r ->> 'comp_grants')::int <> 1 or (r ->> 'badges')::int <> 1 then
    raise exception 'MA8: expected 1 sign-in, 1 live comp grant and 1 badge moved, got %', r; end if;
end $$;
reset role;

do $$ begin
  -- The next Continue with Apple opens the kept account.
  if (select user_id from auth.identities where provider = 'apple' and provider_id = '001234.apple-sub.0001')
     <> '00000000-0000-0000-0000-0000000d0001' then raise exception 'MA9: Apple sign-in should belong to the kept account'; end if;
  -- Email sign-in stays with its own account.
  if (select user_id from auth.identities where provider = 'email' and provider_id = '00000000-0000-0000-0000-0000000d0001')
     <> '00000000-0000-0000-0000-0000000d0001' then raise exception 'MA10: email sign-in must not move'; end if;
  -- Pro and the honor moved; the revoked grant stayed behind.
  if not exists (select 1 from entitlement_grants where user_id = '00000000-0000-0000-0000-0000000d0001' and source = 'comp' and revoked_at is null) then
    raise exception 'MA11: complimentary Pro should be on the kept account'; end if;
  if not exists (select 1 from entitlement_grants where user_id = '00000000-0000-0000-0000-0000000d0002' and revoked_at is not null) then
    raise exception 'MA12: a revoked grant should stay where it was'; end if;
  if not exists (select 1 from rider_badges where user_id = '00000000-0000-0000-0000-0000000d0001' and badge = 'ambassador')
     or exists (select 1 from rider_badges where user_id = '00000000-0000-0000-0000-0000000d0002') then
    raise exception 'MA13: the ambassador badge should move to the kept account'; end if;
  -- Both accounts' audit trails say what happened.
  if (select count(*) from admin_audit_log where action = 'account.merge'
      and target_id in ('00000000-0000-0000-0000-0000000d0001', '00000000-0000-0000-0000-0000000d0002')) <> 2 then
    raise exception 'MA14: the merge should be logged on both accounts'; end if;
end $$;
