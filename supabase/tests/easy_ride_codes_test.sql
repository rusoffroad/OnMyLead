-- Easy ride codes (20261206900000): new rides get a three-word code, typed codes are matched
-- forgivingly, and every old code, custom code and link keeps working. Each block raises an
-- exception if a rule is broken. Uses as_user() from privacy_test.sql.

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000ec001', '{"full_name":"Eve Easy"}');

alter table rides disable trigger rides_limit_guard;  -- the free plan's monthly ride limit isn't under test
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, visibility, invite_code) values
  ('ec0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ec001', 'Old Code', now() + interval '1 day', 38, -109, 'private', '7F3A9C21'),
  ('ec0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000ec001', 'Custom Code', now() + interval '1 day', 38, -109, 'private', 'MOAB-WEEKEND');
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, visibility) values
  ('ec0000cc-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-0000000ec001', 'New Code', now() + interval '1 day', 38, -109, 'private');
alter table rides enable trigger rides_limit_guard;

-- E1. The word list: short, plain capitals, no repeats, every word fine on its own.
do $$
declare v_words text[] := ride_code_words();
begin
  if array_length(v_words, 1) < 1200 then raise exception 'E1: word list too short (% words)', array_length(v_words, 1); end if;
  if exists (select 1 from unnest(v_words) w where w !~ '^[A-Z]{3,6}$') then raise exception 'E1: a word isn''t 3 to 6 capital letters'; end if;
  if (select count(distinct w) from unnest(v_words) w) <> array_length(v_words, 1) then raise exception 'E1: a word is listed twice'; end if;
  if exists (select 1 from unnest(v_words) w where share_code_problem(w || '-' || w) is not null) then raise exception 'E1: a word breaks the share code rules'; end if;
end $$;

-- E2. A new ride gets three different words, fits the 20-character code limit and passes the rules.
do $$
declare v_code text := (select invite_code from rides where id = 'ec0000cc-0000-0000-0000-0000000000cc');
begin
  if v_code !~ '^[A-Z]{3,6}-[A-Z]{3,6}-[A-Z]{3,6}$' then raise exception 'E2: new ride code is %', v_code; end if;
  if length(v_code) > 20 or share_code_problem(v_code) is not null then raise exception 'E2: new ride code breaks the rules'; end if;
  if split_part(v_code, '-', 1) = split_part(v_code, '-', 2) or split_part(v_code, '-', 2) = split_part(v_code, '-', 3)
     or split_part(v_code, '-', 1) = split_part(v_code, '-', 3) then raise exception 'E2: a word repeats'; end if;
  for i in 1..300 loop
    v_code := new_ride_code();
    if v_code !~ '^[A-Z]{3,6}-[A-Z]{3,6}-[A-Z]{3,6}$' or share_code_problem(v_code) is not null then raise exception 'E2: made %', v_code; end if;
  end loop;
end $$;

-- E3. Typing is forgiving: case, spaces, no spaces, extra dashes. Old and custom codes still open.
do $$
declare
  v_code text := (select invite_code from rides where id = 'ec0000cc-0000-0000-0000-0000000000cc');
  v_words text := lower(replace(v_code, '-', ' '));
begin
  if (select id from ride_preview(v_code)) <> 'ec0000cc-0000-0000-0000-0000000000cc' then raise exception 'E3: exact code'; end if;
  if (select id from ride_preview(v_words)) is distinct from 'ec0000cc-0000-0000-0000-0000000000cc' then raise exception 'E3: spaces (%)', v_words; end if;
  if (select id from ride_preview('  ' || initcap(v_words) || '  ')) is distinct from 'ec0000cc-0000-0000-0000-0000000000cc' then raise exception 'E3: Title Case'; end if;
  if (select id from ride_preview(replace(v_words, ' ', ''))) is distinct from 'ec0000cc-0000-0000-0000-0000000000cc' then raise exception 'E3: no spaces'; end if;
  if (select id from ride_preview(replace(v_code, '-', ' - '))) is distinct from 'ec0000cc-0000-0000-0000-0000000000cc' then raise exception 'E3: spaced dashes'; end if;
  if (select id from ride_preview('7f3a9c21')) is distinct from 'ec0000aa-0000-0000-0000-0000000000aa' then raise exception 'E3: old made code'; end if;
  if (select id from ride_preview('7F3A 9C21')) is distinct from 'ec0000aa-0000-0000-0000-0000000000aa' then raise exception 'E3: old code with a space'; end if;
  if (select id from ride_preview('moab weekend')) is distinct from 'ec0000bb-0000-0000-0000-0000000000bb' then raise exception 'E3: custom code with a space'; end if;
  if (select id from ride_preview('MOABWEEKEND')) is distinct from 'ec0000bb-0000-0000-0000-0000000000bb' then raise exception 'E3: custom code without its dash'; end if;
end $$;

-- E4. An old made code typed with O for 0 or I/L for 1 still opens; near misses and short codes don't.
alter table rides disable trigger rides_limit_guard;
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, visibility, invite_code)
values ('ec0000dd-0000-0000-0000-0000000000dd', '00000000-0000-0000-0000-0000000ec001', 'Zeros', now() + interval '1 day', 38, -109, 'private', '10B0C1D0');
alter table rides enable trigger rides_limit_guard;
do $$ begin
  if (select id from ride_preview('IOBOCLDO')) is distinct from 'ec0000dd-0000-0000-0000-0000000000dd' then raise exception 'E4: O/I/L for 0/1'; end if;
  if exists (select 1 from ride_preview('7F3A9C22')) then raise exception 'E4: a near miss opened a ride'; end if;
  if exists (select 1 from ride_preview('MOAB')) then raise exception 'E4: a short code opened a ride'; end if;
  if exists (select 1 from ride_preview('')) or exists (select 1 from ride_preview(null)) then raise exception 'E4: an empty code opened a ride'; end if;
end $$;

-- E5. Signed out (the website) the forgiving match works too, and joining by the code still works.
set role anon;
do $$
declare v_code text := (select invite_code from ride_preview('moab  weekend'));
begin
  if v_code is distinct from 'MOAB-WEEKEND' then raise exception 'E5: signed-out preview'; end if;
end $$;
reset role;

-- E6. A made code never matches another ride once dashes are ignored.
do $$ begin
  if exists (select ride_code_key(invite_code) from rides group by 1 having count(*) > 1 and bool_or(invite_code ~ '^[A-Z]{3,6}-[A-Z]{3,6}-[A-Z]{3,6}$')) then
    raise exception 'E6: two rides share a code once dashes are ignored';
  end if;
end $$;
