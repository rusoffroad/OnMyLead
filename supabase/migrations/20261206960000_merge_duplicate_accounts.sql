-- Duplicate accounts (Chris 2026-12-06: "Sign up with apple account is making multiple accounts").
--
-- One rider can end up with two OnMyLead accounts when they sign in two different ways: Sign in
-- with Apple with "Hide My Email" gives Supabase an @privaterelay.appleid.com address, which never
-- matches the email they used before, and Supabase never joins a social sign-in to an account whose
-- email was not confirmed yet (the confirm email often landed in spam). Each time, Supabase makes a
-- second account, and the rider's Pro and badges stay on the first one.
--
-- This adds two Admin Dashboard tools:
--   admin_duplicate_accounts()            accounts that share a ride name, with how each one signs in;
--   admin_merge_accounts(from, into)      moves the extra account's Apple/Google/Facebook sign-in, its
--                                         complimentary Pro and its badges onto the account the rider
--                                         keeps, so the next "Continue with Apple" opens that account.
--
-- Additive only: two new admin functions. Nothing an app build in riders' hands uses is changed.

-- Accounts that share a ride name (case and spaces ignored), newest group first. Each account
-- shows its email, how it signs in, and when it was made and last used, so the owner can see
-- which one the rider really uses.
create or replace function admin_duplicate_accounts()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((
    with a as (
      select p.id, p.display_name, lower(regexp_replace(btrim(p.display_name), '\s+', ' ', 'g')) as k,
             u.email, u.email_confirmed_at, u.created_at, u.last_sign_in_at, p.last_active_at,
             coalesce((select array_agg(distinct i.provider order by i.provider) from auth.identities i where i.user_id = p.id),
                      array[]::text[]) as providers
      from profiles p
      left join auth.users u on u.id = p.id
      where btrim(coalesce(p.display_name, '')) <> ''
    ),
    g as (
      select k from a group by k having count(*) > 1
    )
    select jsonb_agg(grp order by newest desc)
    from (
      select max(a.created_at) as newest,
             jsonb_build_object('name', min(a.display_name), 'accounts', jsonb_agg(jsonb_build_object(
               'id', a.id, 'display_name', a.display_name, 'email', a.email,
               'email_confirmed_at', a.email_confirmed_at, 'apple_relay', coalesce(a.email ilike '%@privaterelay.appleid.com', false),
               'providers', to_jsonb(a.providers), 'created_at', a.created_at,
               'last_sign_in_at', a.last_sign_in_at, 'last_active_at', a.last_active_at
             ) order by a.created_at)) as grp
      from a join g on g.k = a.k
      group by a.k
    ) x
  ), '[]'::jsonb);
end;
$$;

-- Moves what makes an extra account useful onto the account the rider keeps:
--   * its Apple, Google and Facebook sign-ins (so signing in that way opens the kept account);
--   * its complimentary Pro grants that are still on;
--   * its badges (Brand Ambassador and earned badges), keeping the earliest date.
-- The extra account itself is left in place (with its email sign-in, if it had one) so the owner
-- can look it over and delete it with Delete Account. Returns what moved.
create or replace function admin_merge_accounts(p_from uuid, p_into uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ids int;
  v_grants int;
  v_badges int;
  v_rides int;
  v_subs int;
begin
  perform require_admin();
  if p_from is null or p_into is null or p_from = p_into then raise exception 'pick two different accounts'; end if;
  if not exists (select 1 from profiles where id = p_from) then raise exception 'account to merge not found'; end if;
  if not exists (select 1 from profiles where id = p_into) then raise exception 'account to keep not found'; end if;
  if is_admin(p_from) then raise exception 'an admin account can''t be merged away'; end if;

  -- Sign-ins. Email sign-in stays with its own account (it is the account's email address).
  update auth.identities set user_id = p_into, updated_at = now()
  where user_id = p_from and provider <> 'email';
  get diagnostics v_ids = row_count;

  -- Complimentary Pro that is still on.
  update entitlement_grants set user_id = p_into,
    note = left(concat_ws(' · ', note, 'Moved from a duplicate account'), 500)
  where user_id = p_from and source = 'comp' and revoked_at is null and (ends_at is null or ends_at > now());
  get diagnostics v_grants = row_count;

  -- Badges: copy, keeping the earlier date when the kept account has the same one, then remove.
  insert into rider_badges (user_id, badge, level, earned_at, seen_at)
  select p_into, b.badge, b.level, b.earned_at, b.seen_at from rider_badges b where b.user_id = p_from
  on conflict (user_id, badge, level) do update set earned_at = least(rider_badges.earned_at, excluded.earned_at);
  get diagnostics v_badges = row_count;
  delete from rider_badges where user_id = p_from;

  -- What stays behind, so the owner knows before deleting the extra account.
  select count(*) into v_rides from ride_members where user_id = p_from and status = 'joined';
  select count(*) into v_subs from store_subscriptions where user_id = p_from and status in ('active', 'grace', 'billing_retry', 'paused', 'pending');

  perform log_admin_action('account.merge', 'user', p_into::text,
    jsonb_build_object('from', p_from),
    jsonb_build_object('sign_ins', v_ids, 'comp_grants', v_grants, 'badges', v_badges));
  perform log_admin_action('account.merge', 'user', p_from::text,
    jsonb_build_object('into', p_into),
    jsonb_build_object('sign_ins', v_ids, 'comp_grants', v_grants, 'badges', v_badges));

  return jsonb_build_object('sign_ins', v_ids, 'comp_grants', v_grants, 'badges', v_badges,
    'rides_left', v_rides, 'store_subscriptions_left', v_subs);
end;
$$;

revoke execute on function admin_duplicate_accounts(), admin_merge_accounts(uuid, uuid) from public, anon;
grant execute on function admin_duplicate_accounts(), admin_merge_accounts(uuid, uuid) to authenticated;
