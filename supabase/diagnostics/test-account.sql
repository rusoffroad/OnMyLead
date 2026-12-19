-- Read-only, counts only: is the organizer of the new test rides the same account as the one
-- that made the 2026-12-15 test rides, and how many ride rows does that account have?
with t as (select organizer_id from rides where invite_code = 'SLOPE-BASKET-MARE' limit 1)
select 'same-organizer-as-' || r.name as what,
  (r.organizer_id = (select organizer_id from t))::text as answer
from rides r where r.name in ('Release Test K', 'Release Test N', 'Release Test P', 'Release Test R', 'Release Test S', 'Release Test T')
union all
select 'member-rows-' || m.status::text, count(*)::text
from ride_members m where m.user_id = (select organizer_id from t) group by m.status
union all
select 'member-rows-in-app-statuses', count(*)::text
from ride_members m where m.user_id = (select organizer_id from t) and m.status in ('joined', 'pending', 'waitlisted', 'invited')
union all
select 'rides-organized', count(*)::text from rides where organizer_id = (select organizer_id from t)
union all
select 'profiles-for-organizer', count(*)::text from profiles where id = (select organizer_id from t)
order by 1;
