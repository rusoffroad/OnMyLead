-- Ride pages could not list riders after 20261206700000_remove_ride_member.
-- That migration made ride_members.removed_by a foreign key to profiles, so ride_members gained a
-- second link to profiles. The app (every build in riders' hands, 4.1 included) loads riders with
-- select('*, profiles(display_name, photo_url)'), and PostgREST refuses that embed when two links
-- exist ("more than one relationship was found for 'ride_members' and 'profiles'"). Rides then
-- showed "0 going" and the organizer saw Join Ride.
-- Fix: drop only the removed_by foreign key. The column, its values and remove_ride_member work as
-- before; ride_members keeps a single link to profiles (user_id), the way ride_invites.invited_by
-- was built.
alter table ride_members drop constraint if exists ride_members_removed_by_fkey;
notify pgrst, 'reload schema';
