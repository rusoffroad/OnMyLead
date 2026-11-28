import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';

import {
  AdminButton, AdminColors, AdminPage, Empty, ErrorNote, FilterChips, Loading, Panel, StatusBadge, useConfirm, useToast,
} from '@/components/admin';
import { font, themedStyles } from '@/constants/theme';
import { ACTIVITIES } from '@/core/activities';
import { fmtAgo } from '@/core/admin-format';
import { eventDates } from '@/core/events';
import { useAdminData } from '@/lib/admin';
import {
  adminDeleteWebSource, adminFindNow, adminResolveWebRequest, adminSaveWebSource, adminWebRequests, adminWebSources,
  type WebSourceRow,
} from '@/lib/events';

type ReqFilter = 'open' | 'approved' | 'dismissed' | 'all';
const KINDS: { value: WebSourceRow['kind']; label: string }[] = [
  { value: 'tribe', label: 'Events Calendar Feed' },
  { value: 'ics', label: 'iCalendar Feed' },
  { value: 'jsonld', label: 'Event Page or Listing' },
  { value: 'room58', label: 'Dealer Site (Room58)' },
  { value: 'dx1', label: 'Dealer Site (DX1)' },
  { value: 'dealerspike', label: 'Dealer Site (Dealer Spike)' },
];

/**
 * Events Found on the Web (4.1). The finder reads these sources once a day (every hour it
 * picks up the ones that are due) and publishes what it finds with no approval step. Here the
 * owner adds or pauses sources, runs Find Now, and answers organizers' claims. A bad find is hidden
 * on the Events page (filter Found on the Web); Ask to Remove from a rider hides one at once and
 * shows up here as approved, with Show Again.
 */
export default function AdminWebEvents() {
  const sources = useAdminData(() => adminWebSources(), []);
  const [reqFilter, setReqFilter] = useState<ReqFilter>('open');
  const requests = useAdminData(() => adminWebRequests(reqFilter), [reqFilter]);
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', url: '', kind: 'jsonld' as WebSourceRow['kind'], activity: 'offroad', keywords: '', state: '' });

  const findNow = async (sourceId?: string) => {
    setBusy(sourceId ?? 'all');
    try {
      const r = await adminFindNow(sourceId);
      const added = r.results.reduce((n, x) => n + x.added, 0);
      const failed = r.results.filter((x) => !x.ok).length;
      toast(`${r.results.length} read, ${added} new events${failed ? `, ${failed} failed` : ''}${r.left ? `, ${r.left} left for the next run` : ''}.`, failed ? 'danger' : undefined);
      sources.reload();
    } catch (e) {
      toast((e as Error).message, 'danger');
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (s: WebSourceRow) => {
    setBusy(s.id);
    try {
      await adminSaveWebSource(s.id, { enabled: !s.enabled });
      sources.reload();
    } catch (e) {
      toast((e as Error).message, 'danger');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (s: WebSourceRow) => {
    const r = await confirm({ title: 'Delete This Source?', message: `"${s.name}" is no longer read. Events it already found stay.`, confirmLabel: 'Delete', tone: 'danger' });
    if (!r.ok) return;
    try {
      await adminDeleteWebSource(s.id);
      sources.reload();
    } catch (e) {
      toast((e as Error).message, 'danger');
    }
  };

  const add = async () => {
    setBusy('add');
    try {
      const id = await adminSaveWebSource(null, {
        name: form.name.trim(), url: form.url.trim(), kind: form.kind, activity: form.activity,
        keywords: form.keywords.split(',').map((k) => k.trim()).filter(Boolean),
        state: form.state.trim().toUpperCase() || null,
      });
      setAdding(false);
      setForm({ name: '', url: '', kind: 'jsonld', activity: 'offroad', keywords: '', state: '' });
      sources.reload();
      await findNow(id);
    } catch (e) {
      toast((e as Error).message, 'danger');
    } finally {
      setBusy(null);
    }
  };

  const resolve = async (id: string, kind: 'claim' | 'remove', approve: boolean, title: string) => {
    const r = await confirm(kind === 'claim'
      ? approve
        ? { title: 'Approve This Claim?', message: `The rider becomes the host of "${title}": they can edit it, add photos, the agenda and rides. It loses the Found on the Web tag.`, confirmLabel: 'Approve' }
        : { title: 'Turn Down This Claim?', message: `"${title}" stays a Found on the Web event.`, confirmLabel: 'Turn Down', tone: 'danger' }
      : { title: 'Show This Event Again?', message: `"${title}" is back in Events.`, confirmLabel: 'Show Again' });
    if (!r.ok) return;
    setBusy(id);
    try {
      await adminResolveWebRequest(id, approve);
      requests.reload();
    } catch (e) {
      toast((e as Error).message, 'danger');
    } finally {
      setBusy(null);
    }
  };

  return (
    <AdminPage
      title="Web Events"
      subtitle="Public events found on the web for every activity, published without review. Hide a bad one on Events (Found on the Web)."
      actions={<AdminButton title="Find Now" kind="primary" loading={busy === 'all'} onPress={() => findNow()} />}>
      <Panel title="Claims and Removals" right={<FilterChips
        options={[{ value: 'open', label: 'Waiting' }, { value: 'approved', label: 'Done' }, { value: 'dismissed', label: 'Turned Down' }, { value: 'all', label: 'All' }]}
        value={reqFilter}
        onChange={setReqFilter}
      />}>
        {requests.error ? <ErrorNote error={requests.error} onRetry={requests.reload} /> : null}
        {!requests.data && requests.loading ? <Loading /> : null}
        {requests.data?.length === 0 ? <Empty text={reqFilter === 'open' ? 'No claims waiting.' : 'Nothing in this list.'} /> : null}
        {requests.data?.map((q) => (
          <View key={q.id} style={styles.row}>
            <View style={{ flex: 1, minWidth: 220, gap: 3 }}>
              <View style={styles.titleRow}>
                <Text style={styles.name}>{q.title}</Text>
                <StatusBadge label={q.kind === 'claim' ? 'Claim' : 'Removed'} tone={q.kind === 'claim' ? 'pro' : 'warn'} />
                {q.status !== 'open' ? <StatusBadge label={q.status === 'approved' ? 'Done' : 'Turned Down'} tone="muted" /> : null}
              </View>
              <Text style={styles.sub}>{eventDates(q.starts_at, q.ends_at)} at {q.location_name}{q.state ? `, ${q.state}` : ''}</Text>
              <Text style={styles.sub}>{q.user_name} {fmtAgo(q.created_at)}{q.note ? `: "${q.note}"` : ''}</Text>
            </View>
            <View style={styles.actions}>
              <AdminButton small title="Rider" onPress={() => router.push(`/admin/users/${q.user_id}`)} />
              <AdminButton small title="Event Page" onPress={() => router.push(`/e/${q.share_code}`)} />
              {q.source_url ? <AdminButton small title="Source" onPress={() => Linking.openURL(q.source_url!)} /> : null}
              {q.kind === 'claim' && q.status === 'open' ? (
                <>
                  <AdminButton small kind="primary" title="Approve" loading={busy === q.id} onPress={() => resolve(q.id, 'claim', true, q.title)} />
                  <AdminButton small kind="danger" title="Turn Down" onPress={() => resolve(q.id, 'claim', false, q.title)} />
                </>
              ) : null}
              {q.kind === 'remove' && q.hidden ? <AdminButton small title="Show Again" loading={busy === q.id} onPress={() => resolve(q.id, 'remove', false, q.title)} /> : null}
            </View>
          </View>
        ))}
      </Panel>

      <Panel title="Sources" right={<AdminButton small title={adding ? 'Cancel' : 'Add a Source'} onPress={() => setAdding(!adding)} />}>
        {adding ? (
          <View style={styles.form}>
            <Input label="Name" value={form.name} onChange={(name) => setForm({ ...form, name })} placeholder="Eventbrite: Side by Side" />
            <Input label="Address (https://)" value={form.url} onChange={(url) => setForm({ ...form, url })} placeholder="https://www.eventbrite.com/d/united-states/utv/" />
            <Text style={styles.label}>Kind</Text>
            <FilterChips options={KINDS} value={form.kind} onChange={(kind) => setForm({ ...form, kind })} />
            <Text style={styles.label}>Activity</Text>
            <FilterChips options={ACTIVITIES.map((a) => ({ value: a.id as string, label: a.name }))} value={form.activity} onChange={(activity) => setForm({ ...form, activity })} />
            <Input
              label="Words an event must have (comma separated; empty for a site that only lists this activity)"
              value={form.keywords}
              onChange={(keywords) => setForm({ ...form, keywords })}
              placeholder="utv, sxs, side by side"
            />
            <Input label="State (2 letters, for a dealer page that doesn't say it)" value={form.state} onChange={(state) => setForm({ ...form, state })} placeholder="TX" />
            <AdminButton title="Add and Read It Now" kind="primary" loading={busy === 'add'} onPress={add} />
          </View>
        ) : null}
        {sources.error ? <ErrorNote error={sources.error} onRetry={sources.reload} /> : null}
        {!sources.data && sources.loading ? <Loading /> : null}
        {sources.data?.length === 0 ? <Empty text="No sources yet." /> : null}
        {sources.data?.map((s) => (
          <View key={s.id} style={styles.row}>
            <View style={{ flex: 1, minWidth: 220, gap: 3 }}>
              <View style={styles.titleRow}>
                <Text style={styles.name}>{s.name}</Text>
                <StatusBadge label={ACTIVITIES.find((a) => a.id === s.activity)?.name ?? s.activity} tone="neutral" />
                {!s.enabled ? <StatusBadge label="Paused" tone="muted" /> : null}
                {s.last_ok === false ? <StatusBadge label="Failed" tone="danger" /> : null}
                <StatusBadge label={`${s.live} Live`} tone={s.live ? 'ok' : 'muted'} />
              </View>
              <Text style={styles.sub} numberOfLines={1}>{s.url}</Text>
              <Text style={styles.sub}>
                {s.last_run_at ? `Read ${fmtAgo(s.last_run_at)}: ${s.last_message ?? ''}` : 'Not read yet.'}
                {s.keywords.length ? ` Words: ${s.keywords.join(', ')}.` : ''}
                {s.state ? ` ${s.state}.` : ''}
              </Text>
            </View>
            <View style={styles.actions}>
              <AdminButton small title="Read Now" loading={busy === s.id} onPress={() => findNow(s.id)} />
              <AdminButton small title={s.enabled ? 'Pause' : 'Turn On'} onPress={() => toggle(s)} />
              <AdminButton small kind="danger" title="Delete" onPress={() => remove(s)} />
            </View>
          </View>
        ))}
      </Panel>
    </AdminPage>
  );
}

function Input({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={AdminColors.faint}
        autoCapitalize="none"
        accessibilityLabel={label}
        style={styles.input}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap', paddingVertical: 12, borderTopWidth: 1, borderTopColor: AdminColors.line },
  titleRow: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  name: { fontFamily: font(700, 'display'), fontSize: 20, lineHeight: 23, color: AdminColors.text },
  sub: { fontFamily: font(500), fontSize: 13.5, color: AdminColors.dim },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  form: { gap: 10, paddingBottom: 12 },
  label: { fontFamily: font(600), fontSize: 13, color: AdminColors.dim },
  input: {
    height: 42, borderRadius: 10, borderWidth: 1, borderColor: AdminColors.line, backgroundColor: AdminColors.raised,
    paddingHorizontal: 12, color: AdminColors.text, fontFamily: font(500), fontSize: 14,
  },
}));
