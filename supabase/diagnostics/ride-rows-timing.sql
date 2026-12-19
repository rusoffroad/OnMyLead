-- Read-only, no rider data: for the recent test rides, when the ride was made and when its
-- organizer row was made (seconds apart), to tell "trigger wrote it at once" from "backfilled".
select r.name as ride, r.status::text as ride_status, r.visibility::text as visibility,
  to_char(r.created_at at time zone 'utc', 'MM-DD HH24:MI:SS') as ride_made_utc,
  to_char(m.created_at at time zone 'utc', 'MM-DD HH24:MI:SS') as row_made_utc,
  round(extract(epoch from (m.created_at - r.created_at)))::text as seconds_later,
  m.status::text || '/' || m.role::text as member,
  (m.left_at is not null)::text as has_left_at
from rides r left join ride_members m on m.ride_id = r.id and m.user_id = r.organizer_id
where r.created_at >= timestamptz '2026-12-15 00:00:00+00'
order by r.created_at;
