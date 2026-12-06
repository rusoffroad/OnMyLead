import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import {
  AdminButton, AdminColors, AdminPage, Columns, DataTable, Empty, ErrorNote, Fields, Loading, Panel, planTone, StatGrid,
  ROLE, SocialContentCard, StatTile, StatusBadge, SuspendPanel, useConfirm, useToast,
} from '@/components/admin';
import { font, themedStyles } from '@/constants/theme';
import { actionLabel, daysLeft, fmtAgo, fmtDate, fmtDateTime, fmtInt } from '@/core/admin-format';
import { suspensionLabel } from '@/core/moderation';
import * as admin from '@/lib/admin';
import * as growthApi from '@/lib/admin-growth';
import { adminRemoveAvatar, useAvatar } from '@/lib/avatars';
import { RiderPhoto } from '@/components/rider-photo';
import { GroupPhoto } from '@/components/group-photo';
import { groupPhotoUrl } from '@/core/group-photo';
import { adminRemoveGroupPhoto, adminUserGroups, type AdminGroup } from '@/lib/group-photos';
import { supabaseUrl } from '@/lib/supabase';
import { BadgePatch } from '@/components/badge-patch';
import { badgeTitle, HONORS, isBadgeKey, type BadgeLevel, type HonorDef } from '@/core/badges';
import { adminRiderSocial } from '@/lib/social';
import { signInLabel } from '@/core/duplicate-accounts';

const STATUS: Record<string, string> = { scheduled: 'Upcoming', live: 'Riding Now', ended: 'Completed', cancelled: 'Cancelled' };

export default function UserDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = admin.useAdminData(() => admin.user(id), [id]);
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  // Test accounts are left out of rider counts (Signups and Downloads). Hidden until that server update is on.
  const growth = admin.useAdminData(() => growthApi.growthSummary(null, null), [id]);
  // Their Rider Safety and Liability Agreement records (empty until the migration is live).
  const agreements = admin.useAdminData(() => admin.riderAgreements('', 0, 20, id), [id]);
  const social = admin.useAdminData(() => adminRiderSocial(id), [id]);
  const photo = useAvatar(id);
  // The riding groups they run, with group photos (empty until the group photo server update is on).
  const ownGroups = admin.useAdminData(() => adminUserGroups(id), [id]);
  // Their badges (empty until the Brand Ambassador server update is on).
  const badges = admin.useAdminData(() => admin.userBadges(id), [id]);
  // Other accounts with the same ride name (a rider who signed in a second way). Empty until the server update is on.
  const dupes = admin.useAdminData(() => admin.duplicateAccounts(), [id]);

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await fn();
      toast(done);
      reload();
    } catch (e) {
      toast((e as Error).message, 'danger');
    } finally {
      setBusy(null);
    }
  };

  if (!data) {
    return (
      <AdminPage title="User">
        {error ? <ErrorNote error={error} onRetry={reload} /> : loading ? <Loading /> : null}
      </AdminPage>
    );
  }

  const { profile: p, state: s } = data;
  const name = p.display_name || 'No Name Yet';
  const isAdmin = s.is_admin;
  const comps = data.grants.filter((g) => g.source === 'comp' && !g.revoked_at && (!g.ends_at || new Date(g.ends_at) > new Date()));

  const isTest = !!growth.data?.test_list.some((t) => t.user_id === p.id);
  const toggleTest = async () => {
    const r = await confirm(isTest
      ? { title: `Count ${name} as a Rider?`, message: 'The account is counted in Registered Riders again.', confirmLabel: 'Count as Rider' }
      : { title: `Mark ${name} as a Test Account?`, message: 'The account stays as it is; it is only left out of rider counts on Signups and Downloads.', confirmLabel: 'Mark as Test Account', reasonLabel: 'Note (optional)' });
    if (r.ok) {
      run('test', () => growthApi.setTestAccount(p.id, !isTest, r.reason ?? undefined), isTest ? 'Counted as a rider again.' : 'Marked as a test account.')
        .then(growth.reload);
    }
  };
  const del = async () => {
    const r = await confirm({
      title: `Delete ${name}'s Account?`,
      message: 'This permanently deletes the account and everything in it: profile, garage, groups, and rides they organized (their riders are told). It can\'t be undone. The audit log keeps a record that it happened.',
      confirmLabel: 'Delete Account', tone: 'danger', requireText: p.email ?? name,
      reasonLabel: 'Reason', reasonInitial: data.deletion_request ? 'Requested by the rider' : '', reasonRequired: true,
    });
    if (r.ok) {
      setBusy('delete');
      try {
        await admin.deleteUser(p.id, r.reason ?? '');
        toast('Account deleted.');
        router.replace('/admin/users');
      } catch (e) {
        toast((e as Error).message, 'danger');
        setBusy(null);
      }
    }
  };
  const merge = async (into: admin.DuplicateAccount) => {
    const intoName = into.display_name || into.email || 'that account';
    const r = await confirm({
      title: `Merge ${name}'s Account Into ${intoName}?`,
      message: `This account's Apple, Google and Facebook sign-ins, complimentary Pro and badges move to ${intoName} (${into.email ?? 'no email'}). After this, signing in that way opens ${intoName}. This account stays so you can check it, then delete it.`,
      confirmLabel: 'Merge Accounts',
    });
    if (!r.ok) return;
    setBusy(`merge-${into.id}`);
    try {
      const m = await admin.mergeAccounts(p.id, into.id);
      const left = [m.rides_left ? `${m.rides_left} ${m.rides_left === 1 ? 'ride' : 'rides'}` : '', m.store_subscriptions_left ? 'a store subscription' : '']
        .filter(Boolean).join(' and ');
      toast(`Moved ${m.sign_ins} ${m.sign_ins === 1 ? 'sign-in' : 'sign-ins'}, ${m.comp_grants} Pro ${m.comp_grants === 1 ? 'grant' : 'grants'} and ${m.badges} ${m.badges === 1 ? 'badge' : 'badges'}.${left ? ` Still on this account: ${left}.` : ''}`);
      reload();
      dupes.reload();
      badges.reload();
    } catch (e) {
      toast((e as Error).message, 'danger');
    } finally {
      setBusy(null);
    }
  };
  const extend = async () => {
    const r = await confirm({
      title: 'Extend Pro Trial',
      message: s.trial_state === 'active'
        ? `The trial ends ${fmtDate(s.trial_ends_at)}. Add days to it.`
        : s.trial_state === 'none'
          ? 'This account never had a trial. This gives one, starting today, for the days you choose.'
          : 'The trial has ended. Extending it starts Pro again from today for the days you add.',
      confirmLabel: 'Extend Trial', reasonLabel: 'Days to Add (1 to 365)', reasonNumeric: true, reasonInitial: '7', reasonRequired: true,
    });
    const days = Number(r.reason);
    if (r.ok && days >= 1 && days <= 365) run('extend', () => admin.extendTrial(p.id, days), `Trial extended by ${days} ${days === 1 ? 'day' : 'days'}.`);
  };
  const grant = async () => {
    const r = await confirm({
      title: 'Grant Complimentary Pro',
      message: 'Gives Pro without any payment. It is separate from App Store and Google Play billing and you can revoke it at any time. Leave the days empty for no end date.',
      confirmLabel: 'Grant Pro', reasonLabel: 'Days (empty = until revoked)', reasonNumeric: true,
    });
    if (!r.ok) return;
    const days = Number(r.reason || 0);
    const endsAt = days > 0 ? new Date(Date.now() + days * 86_400_000).toISOString() : null;
    run('grant', () => admin.grantComp(p.id, endsAt, 'Granted from the Admin Dashboard'), 'Complimentary Pro granted.');
  };
  // Badges OnMyLead gives (Founder, Brand Ambassador): give or take back from here.
  const toggleHonor = async (h: HonorDef) => {
    const has = !!badges.data?.some((b) => b.badge === h.key);
    const r = await confirm(has
      ? { title: `Take Back ${name}'s ${h.name} Badge?`, message: 'The badge comes off their profile, the Feed and beside their name. Their Pro and everything else stay as they are.', confirmLabel: 'Take Back Badge', tone: 'danger' }
      : { title: `Give ${name} the ${h.name} Badge?`, message: 'They get the badge beside their name and on their profile, and a notification about it. It doesn’t change their plan; give Complimentary Pro separately.', confirmLabel: 'Give Badge' });
    if (r.ok) {
      run(h.key, () => (has ? admin.revokeBadge(p.id, h.key) : admin.grantBadge(p.id, h.key)),
        has ? `${h.name} badge taken back.` : `${h.name} badge given.`).then(badges.reload);
    }
  };
  const removePhoto = async () => {
    const r = await confirm({
      title: `Remove ${name}'s Profile Picture?`,
      message: 'The picture is deleted and they show as their initial again. They can upload a new one. Their account and everything else stay as they are.',
      confirmLabel: 'Remove Picture', tone: 'danger', reasonLabel: 'Reason (kept in the audit log)', reasonRequired: true,
    });
    if (r.ok) run('photo', () => adminRemoveAvatar(p.id, r.reason ?? ''), 'Profile picture removed.');
  };
  const removeGroupPhoto = async (g: AdminGroup) => {
    const r = await confirm({
      title: `Remove the ${g.name} Group Photo?`,
      message: 'The photo is deleted and the group shows its initials again. The group and everyone in it stay as they are, and the owner can upload a new one.',
      confirmLabel: 'Remove Photo', tone: 'danger', reasonLabel: 'Reason (kept in the audit log)', reasonRequired: true,
    });
    if (r.ok) run(`group-${g.id}`, () => adminRemoveGroupPhoto(g.id, id, r.reason ?? ''), 'Group photo removed.').then(ownGroups.reload);
  };
  const revoke = async (g: admin.Grant) => {
    const r = await confirm({
      title: 'Revoke Complimentary Pro?',
      message: `${name} goes back to whatever else they have (a trial, an App Store or Google Play subscription, or Free). Nothing they made is removed.`,
      confirmLabel: 'Revoke', tone: 'danger',
    });
    if (r.ok) run(`revoke-${g.id}`, () => admin.revokeGrant(g.id), 'Complimentary Pro revoked.');
  };

  return (
    <AdminPage
      title={name}
      subtitle={p.email ?? undefined}
      actions={
        <>
          <StatusBadge label={s.pro_source === 'comp' ? 'Pro (Complimentary)' : s.label} tone={planTone(s.label)} />
          {s.suspended ? <StatusBadge label={suspensionLabel(p.banned_until) ?? 'Suspended'} tone="danger" /> : null}
          {s.deletion_requested ? <StatusBadge label="Deletion Requested" tone="warn" /> : null}
        </>
      }>
      {data.deletion_request && !data.deletion_request.handled_at ? (
        <View style={styles.banner}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.bannerTitle}>Asked to Delete Their Account {fmtAgo(data.deletion_request.requested_at)}</Text>
            {data.deletion_request.reason ? <Text style={styles.bannerText}>&ldquo;{data.deletion_request.reason}&rdquo;</Text> : null}
          </View>
          <AdminButton title="Delete Account" kind="danger" onPress={del} loading={busy === 'delete'} />
        </View>
      ) : null}

      <StatGrid>
        <StatTile label="Rides Organized" value={fmtInt(data.ride_counts.organized)} hint={`${fmtInt(data.rides_created_this_month)} created this month`} />
        <StatTile label="Rides Joined" value={fmtInt(data.ride_counts.joined)} hint={`${fmtInt(data.ride_counts.completed)} completed`} />
        <StatTile label="Led or Swept" value={fmtInt(data.ride_counts.leader + data.ride_counts.sweep)} hint={`${fmtInt(data.ride_counts.leader)} as leader, ${fmtInt(data.ride_counts.sweep)} as tail gunner`} />
        <StatTile label="Reports About Them" value={fmtInt(data.reports_about.length)} tone={data.reports_about.some((r) => r.status === 'open') ? 'admin' : 'neutral'} hint={`They filed ${fmtInt(data.reports_by)}`} />
      </StatGrid>

      <Columns>
        <Panel title="Profile">
          <Fields rows={[
            ['Registered', fmtDateTime(p.created_at)],
            ['Email Confirmed', p.email_confirmed_at ? fmtDate(p.email_confirmed_at) : 'Not yet'],
            ['Last Signed In', fmtAgo(p.last_sign_in_at)],
            ['Last Active', fmtAgo(p.last_active_at)],
            ['Experience', p.experience_level ? p.experience_level[0].toUpperCase() + p.experience_level.slice(1) : '—'],
            ['Rides', p.riding_types.length ? p.riding_types.join(', ') : '—'],
            ['Region', p.region ?? '—'],
            ['Riding Groups Owned', fmtInt(data.groups)],
            ['Role', isAdmin ? `Admin since ${fmtDate(data.admin?.granted_at)}` : 'Rider'],
          ]} />
          {isAdmin ? <Text style={styles.note}>Admin access is granted or removed only in the database, never from the dashboard.</Text> : null}
          <View style={styles.photoRow}>
            <RiderPhoto userId={p.id} size={64} fallback={<View style={styles.noPhoto}><Text style={styles.note}>None</Text></View>} />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.photoLabel}>Profile Picture</Text>
              {photo ? (
                <AdminButton title="Remove Picture" kind="danger" small onPress={removePhoto} loading={busy === 'photo'} />
              ) : (
                <Text style={styles.note}>No picture uploaded. Riders see their initial.</Text>
              )}
            </View>
          </View>
        </Panel>

        <Panel title="Pro and Billing">
          <Fields rows={[
            ['Plan', s.label],
            ['Pro Until', s.pro_source === 'admin' ? 'Always (Admin)' : s.pro_until ? fmtDate(s.pro_until) : s.label === 'Free' ? '—' : 'Until revoked'],
            ['Trial', s.trial_state === 'none' ? 'Never had one' : s.trial_state === 'active' ? `Active, ${daysLeft(s.trial_ends_at)} days left (ends ${fmtDate(s.trial_ends_at)})` : s.trial_state === 'expired' ? `Ended ${fmtDate(s.trial_ends_at)}` : 'Revoked'],
            ['Store Subscription', s.apple_status ? `${s.paid_store === 'google' ? 'Google Play' : 'App Store'}, ${s.apple_product?.endsWith('annual') ? 'Annual' : 'Monthly'}, ${s.apple_status}${s.apple_expires_at ? `, renews or ends ${fmtDate(s.apple_expires_at)}` : ''}` : 'None'],
            ['Auto-Renew', s.apple_auto_renew == null ? '—' : s.apple_auto_renew ? 'On' : 'Off'],
          ]} />
          {!isAdmin ? (
            <View style={styles.actions}>
              <AdminButton title={s.trial_state === 'none' ? 'Give a Pro Trial' : 'Extend Trial'} onPress={extend} loading={busy === 'extend'} small />
              <AdminButton title="Grant Complimentary Pro" onPress={grant} loading={busy === 'grant'} small />
            </View>
          ) : null}
          {comps.map((g) => (
            <View key={g.id} style={styles.grant}>
              <Text style={styles.grantText}>Complimentary Pro {g.ends_at ? `until ${fmtDate(g.ends_at)}` : 'with no end date'}, granted {fmtDate(g.created_at)}</Text>
              <AdminButton title="Revoke" kind="danger" small onPress={() => revoke(g)} loading={busy === `revoke-${g.id}`} />
            </View>
          ))}
          <Text style={styles.note}>App Store and Google Play billing is shown as the store reports it and can&apos;t be changed here.</Text>
        </Panel>
      </Columns>

      {ownGroups.data && ownGroups.data.length ? (
        <Panel title="Riding Groups They Run">
          {ownGroups.data.map((g) => {
            const uri = groupPhotoUrl(supabaseUrl, g.photo_path, id);
            return (
              <View key={g.id} style={styles.photoRow}>
                <GroupPhoto uri={uri} name={g.name} size={64} radius={14} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.photoLabel}>{g.name}</Text>
                  <Text style={styles.note}>{`${fmtInt(g.riders)} ${g.riders === 1 ? 'rider' : 'riders'}, made ${fmtDate(g.created_at)}`}</Text>
                  {uri ? (
                    <AdminButton title="Remove Group Photo" kind="danger" small onPress={() => removeGroupPhoto(g)} loading={busy === `group-${g.id}`} />
                  ) : (
                    <Text style={styles.note}>No group photo.</Text>
                  )}
                </View>
              </View>
            );
          })}
        </Panel>
      ) : null}

      <Panel title="Badges">
        {badges.error ? <Text style={styles.note}>Badges aren&apos;t available here until the badge server update is on.</Text> : null}
        {badges.data ? (
          <>
            <View style={styles.badgeRow}>
              {badges.data.filter((b) => isBadgeKey(b.badge)).length === 0 ? <Empty text="No badges yet." /> : null}
              {badges.data.map((b) => (isBadgeKey(b.badge) ? (
                <View key={`${b.badge}${b.level}`} style={styles.badgeChip}>
                  <BadgePatch badge={b.badge} level={b.level as BadgeLevel} size={28} />
                  <Text style={styles.grantText}>{badgeTitle({ badge: b.badge, level: b.level as BadgeLevel })}</Text>
                </View>
              ) : null))}
            </View>
            <View style={styles.actions}>
              {HONORS.map((h) => {
                const has = badges.data!.some((b) => b.badge === h.key);
                return (
                  <AdminButton key={h.key} title={has ? `Take Back ${h.name}` : `Give ${h.name}`} kind={has ? 'danger' : undefined}
                    small onPress={() => toggleHonor(h)} loading={busy === h.key} />
                );
              })}
            </View>
            <Text style={styles.note}>OnMyLead Founder and Brand Ambassador are the badges you give. Every other badge is earned by riding and can&apos;t be changed here.</Text>
          </>
        ) : null}
      </Panel>

      {(() => {
        const others = dupes.data?.find((g) => g.accounts.some((a) => a.id === p.id))?.accounts.filter((a) => a.id !== p.id) ?? [];
        const me = dupes.data?.flatMap((g) => g.accounts).find((a) => a.id === p.id);
        if (!others.length) return null;
        return (
          <Panel title="Other Accounts With This Name">
            <Text style={styles.note}>
              {`This account signs in with ${signInLabel(me?.providers, me?.apple_relay)}. If it's the same rider, merge the account they don't use into the one they keep.`}
            </Text>
            {others.map((o) => (
              <View key={o.id} style={[styles.actions, { alignItems: 'center' }]}>
                <View style={{ flex: 1, minWidth: 200, gap: 1 }}>
                  <Text style={styles.grantText} onPress={() => router.push(`/admin/users/${o.id}`)}>{`${o.display_name || 'No Name Yet'} · ${o.email ?? 'no email'}`}</Text>
                  <Text style={styles.note}>{`${signInLabel(o.providers, o.apple_relay)} · registered ${fmtDate(o.created_at)} · active ${fmtAgo(o.last_active_at)}`}</Text>
                </View>
                <AdminButton title={`Merge Into ${o.display_name || 'This Account'}`} small onPress={() => merge(o)} loading={busy === `merge-${o.id}`} />
              </View>
            ))}
          </Panel>
        );
      })()}

      <Panel title="Rides">
        <DataTable
          columns={[
            { key: 'name', title: 'Ride', flex: 2, render: (r) => r.name },
            { key: 'when', title: 'Meets', width: 130, render: (r) => fmtDate(r.meet_at) },
            { key: 'role', title: 'Their Role', width: 120, render: (r) => ROLE[r.role] ?? r.role },
            { key: 'status', title: 'Status', width: 120, render: (r) => STATUS[r.status] ?? r.status },
            { key: 'area', title: 'Area', flex: 1, hideOnPhone: true, render: (r) => [r.meet_area_label, r.meet_state].filter(Boolean).join(', ') || '—' },
          ]}
          rows={data.rides}
          rowKey={(r) => r.id}
          onRowPress={(r) => router.push(`/admin/rides/${r.id}`)}
          empty="Hasn't joined or organized a ride yet."
        />
      </Panel>

      <Columns>
        <Panel title="Garage">
          {data.vehicles.length === 0 ? <Empty text="No machines saved." /> : null}
          {data.vehicles.map((v) => (
            <View key={v.id} style={styles.vehicle}>
              <Text style={styles.vehicleName}>{v.nickname || [v.year, v.make, v.model].filter(Boolean).join(' ') || 'Unnamed Machine'}</Text>
              <Text style={styles.vehicleSub}>{[v.nickname ? [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ') : v.trim, v.kind === 'sxs_utv' ? 'SxS / UTV' : 'Vehicle'].filter(Boolean).join(', ')}</Text>
            </View>
          ))}
        </Panel>
        <Panel title="Reports" right={<AdminButton title="Open Reports" small onPress={() => router.push('/admin/reports')} />}>
          {data.reports_about.length === 0 ? <Empty text="No one has reported this rider or their rides." /> : null}
          {data.reports_about.map((r) => (
            <View key={r.id} style={styles.report}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Text style={styles.reportReason}>{r.reason}</Text>
                <StatusBadge label={r.status[0].toUpperCase() + r.status.slice(1)} tone={r.status === 'open' ? 'admin' : r.status === 'reviewing' ? 'warn' : 'muted'} />
              </View>
              <Text style={styles.reportSub}>{r.kind === 'ride' ? `About the ride ${r.ride_name ?? '(removed)'}` : 'About this rider'}, from {r.reporter_name || 'a rider'}, {fmtAgo(r.created_at)}</Text>
              {r.details ? <Text style={styles.reportDetails}>{r.details}</Text> : null}
            </View>
          ))}
        </Panel>
      </Columns>

      <Panel title="Posts and Comments">
        {social.data && !social.data.posts.length && !social.data.comments.length ? (
          <Empty text="No posts or comments on the Feed." />
        ) : null}
        {social.data?.posts.map((c) => (
          <SocialContentCard
            key={c.id}
            onDone={social.reload}
            c={{
              kind: 'post', id: c.id, authorId: id, body: c.body, photoPath: c.photo_path, createdAt: c.created_at,
              hiddenAt: c.hidden_at, hiddenReason: c.hidden_reason, hiddenBy: c.hidden_by,
              note: `${c.likes} likes, ${c.comments} comments${c.reports ? `, ${c.reports} reports` : ''}`,
            }}
          />
        ))}
        {social.data?.comments.map((c) => (
          <SocialContentCard
            key={c.id}
            onDone={social.reload}
            c={{
              kind: 'comment', id: c.id, authorId: id, body: c.body, createdAt: c.created_at,
              hiddenAt: c.hidden_at, hiddenReason: c.hidden_reason, hiddenBy: c.hidden_by,
              note: `${c.parent_id ? 'Reply on' : 'On'} ${c.owner_name}’s ${c.item_key.split(':')[0]}${c.likes ? `, ${c.likes} ${c.likes === 1 ? 'like' : 'likes'}` : ''}${c.reports ? `, ${c.reports} reports` : ''}`,
            }}
          />
        ))}
      </Panel>

      <Panel title="Safety Agreement" right={<AdminButton title="All Agreements" small onPress={() => router.push('/admin/agreements')} />}>
        {agreements.error ? <Text style={styles.note}>Agreement records aren&apos;t available yet.</Text> : null}
        {agreements.data && agreements.data.rows.length === 0 ? (
          <Empty text={`Hasn’t agreed to version ${agreements.data.current_version} yet. They’re asked the next time they open the app or the website.`} />
        ) : null}
        {agreements.data?.rows.map((a) => (
          <View key={a.id} style={styles.audit}>
            <Text style={styles.auditAction}>
              Agreed to version {a.agreement_version}{a.text_matches ? '' : ' (different text shown)'}, {[a.platform, a.device, a.app_version].filter(Boolean).join(', ')}{a.ip_address ? `, IP ${a.ip_address}` : ''}
            </Text>
            <Text style={styles.auditAt}>{fmtDateTime(a.accepted_at)}</Text>
          </View>
        ))}
      </Panel>

      <Panel title="Admin History">
        {data.audit.length === 0 ? <Empty text="No admin actions on this account." /> : null}
        {data.audit.map((a) => (
          <View key={a.id} style={styles.audit}>
            <Text style={styles.auditAction}>{actionLabel(a.action)}</Text>
            <Text style={styles.auditAt}>{fmtDateTime(a.created_at)}</Text>
          </View>
        ))}
      </Panel>

      {!isAdmin ? (
        <Panel title="Account">
          <Text style={styles.note}>Suspending signs the rider out and blocks sign-in for a set time. A ban and deleting are permanent.</Text>
          {growth.data ? (
            <Text style={styles.note}>{isTest ? 'Test account: left out of rider counts.' : 'Counted as a real rider on Signups and Downloads.'}</Text>
          ) : null}
          <View style={styles.actions}>
            {growth.data ? (
              <AdminButton title={isTest ? 'Count as Rider' : 'Mark as Test Account'} onPress={toggleTest} loading={busy === 'test'} />
            ) : null}
            <AdminButton title="Delete Account" kind="danger" onPress={del} loading={busy === 'delete'} />
          </View>
          <SuspendPanel userId={p.id} name={name} bannedUntil={s.suspended ? p.banned_until : null} onDone={reload} />
        </Panel>
      ) : null}
    </AdminPage>
  );
}

const styles = themedStyles(() => ({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap', borderRadius: 14, borderWidth: 1, borderColor: `${AdminColors.amber}66`, backgroundColor: `${AdminColors.amber}14`, padding: 16 },
  bannerTitle: { fontFamily: font(700), fontSize: 15.5, color: AdminColors.text },
  bannerText: { fontFamily: font(500), fontSize: 14.5, color: AdminColors.dim },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { fontFamily: font(500), fontSize: 13, lineHeight: 18, color: AdminColors.faint },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  noPhoto: { width: 64, height: 64, borderRadius: 32, borderWidth: 1, borderColor: AdminColors.faint, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  photoLabel: { fontFamily: font(700), fontSize: 14, color: AdminColors.text },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badgeChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: AdminColors.page, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10 },
  grant: { flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'space-between', backgroundColor: AdminColors.page, borderRadius: 10, padding: 10 },
  grantText: { flex: 1, fontFamily: font(600), fontSize: 14, color: AdminColors.text },
  vehicle: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: AdminColors.line, gap: 2 },
  vehicleName: { fontFamily: font(700), fontSize: 15, color: AdminColors.text },
  vehicleSub: { fontFamily: font(500), fontSize: 13.5, color: AdminColors.dim },
  report: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: AdminColors.line, gap: 4 },
  reportReason: { fontFamily: font(700), fontSize: 15, color: AdminColors.text },
  reportSub: { fontFamily: font(500), fontSize: 13, color: AdminColors.dim },
  reportDetails: { fontFamily: font(500), fontSize: 14, lineHeight: 20, color: AdminColors.text },
  audit: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: AdminColors.line },
  auditAction: { fontFamily: font(600), fontSize: 14.5, color: AdminColors.text },
  auditAt: { fontFamily: font(500), fontSize: 13.5, color: AdminColors.dim },
}));
