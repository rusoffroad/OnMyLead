/** Every page of the dashboard, in menu order. Groups become headings in the menu. */
export type AdminSection = { key: string; title: string; href: string; group: 'People' | 'Rides' | 'Money' | 'System' };

export const ADMIN_SECTIONS: AdminSection[] = [
  { key: 'overview', title: 'Overview', href: '/admin', group: 'People' },
  { key: 'usage', title: 'Usage', href: '/admin/usage', group: 'People' },
  { key: 'growth', title: 'Signups and Downloads', href: '/admin/growth', group: 'People' },
  { key: 'users', title: 'Users', href: '/admin/users', group: 'People' },
  { key: 'trials', title: 'Pro Trials', href: '/admin/trials', group: 'People' },
  { key: 'reports', title: 'Reports', href: '/admin/reports', group: 'People' },
  { key: 'contact', title: 'Contact Messages', href: '/admin/contact', group: 'People' },
  { key: 'email', title: 'Email Riders', href: '/admin/email', group: 'People' },
  { key: 'push', title: 'Push Riders', href: '/admin/push', group: 'People' },
  { key: 'agreements', title: 'Rider Agreements', href: '/admin/agreements', group: 'People' },
  { key: 'reviews', title: 'Store Reviews', href: '/admin/reviews', group: 'People' },
  { key: 'rides', title: 'Rides', href: '/admin/rides', group: 'Rides' },
  { key: 'trails', title: 'Rider Trails', href: '/admin/trails', group: 'Rides' },
  { key: 'trail-widths', title: 'Trail Widths', href: '/admin/trail-widths', group: 'Rides' },
  { key: 'park-trails', title: 'Park Trails', href: '/admin/park-trails', group: 'Rides' },
  { key: 'events', title: 'Events', href: '/admin/events', group: 'Rides' },
  { key: 'web-events', title: 'Web Events', href: '/admin/web-events', group: 'Rides' },
  { key: 'riding-spots', title: 'Places to Ride', href: '/admin/riding-spots', group: 'Rides' },
  { key: 'analytics', title: 'Analytics', href: '/admin/analytics', group: 'Rides' },
  { key: 'subscriptions', title: 'Subscriptions', href: '/admin/subscriptions', group: 'Money' },
  { key: 'promo-codes', title: 'Promo Codes', href: '/admin/promo-codes', group: 'Money' },
  { key: 'referrals', title: 'Referrals', href: '/admin/referrals', group: 'Money' },
  { key: 'exports', title: 'CSV Exports', href: '/admin/exports', group: 'Money' },
  { key: 'help', title: 'Help Center', href: '/admin/help', group: 'System' },
  { key: 'app-health', title: 'App Health', href: '/admin/app-health', group: 'System' },
  { key: 'releases', title: 'Releases', href: '/admin/releases', group: 'System' },
  { key: 'features', title: 'Features', href: '/admin/features', group: 'System' },
  { key: 'settings', title: 'Settings', href: '/admin/settings', group: 'System' },
  { key: 'audit', title: 'Audit Log', href: '/admin/audit', group: 'System' },
];

/** The section a path belongs to (/admin/users/abc -> users). */
export function sectionFor(pathname: string): AdminSection {
  const rest = pathname.replace(/^\/admin\/?/, '');
  const first = rest.split('/')[0];
  return ADMIN_SECTIONS.find((s) => s.key === first) ?? ADMIN_SECTIONS[0];
}
