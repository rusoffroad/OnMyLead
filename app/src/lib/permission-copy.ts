/**
 * What each permission is called, why OnMyLead needs it and how its status reads, shared by
 * You > Permissions (app/permissions.tsx) and the Home banner (components/permission-banner.tsx).
 */
import type { IconName } from '@/components/icon';
import type { PermissionId, PermissionPlatform, PermissionStatus } from '@/core/permissions';
import { t } from '@/lib/i18n';

export const PERMISSION_ICONS: Record<PermissionId, IconName> = {
  location: 'pin',
  locationAlways: 'lock',
  preciseLocation: 'locate',
  googleAccuracy: 'locate',
  notifications: 'bell',
  bluetooth: 'bluetooth',
  motion: 'tilt',
  camera: 'image',
  music: 'music',
  localNetwork: 'dish',
  tracking: 'megaphone',
};

export function permissionCopy(id: PermissionId, platform: PermissionPlatform): { title: string; why: string } {
  switch (id) {
    case 'location':
      return { title: t('Location'), why: t('Shows you on the map and shares your spot with your ride.') };
    case 'locationAlways':
      return { title: t('Location While Locked'), why: t('Keeps sharing with your phone locked on the mount. Needs Location set to Always.') };
    case 'preciseLocation':
      return { title: t('Precise Location'), why: t('Without it, your dot can show a mile or more from where you are.') };
    case 'googleAccuracy':
      return { title: t('Google Location Accuracy'), why: t('Without it, some Android phones place you miles off.') };
    case 'notifications':
      return { title: t('Notifications'), why: t('Status taps, EMERGENCY alerts, chat and ride changes.') };
    case 'bluetooth':
      return { title: t('Bluetooth'), why: t('Passes spots, taps and EMERGENCY between riders when there is no service.') };
    case 'motion':
      return { title: t('Motion and Fitness'), why: t('The tilt meter and Crash Alert.') };
    case 'camera':
      return { title: t('Camera'), why: t('Take a profile, garage, event or group photo.') };
    case 'music':
      return platform === 'android'
        ? { title: t('Notification Access'), why: t('Lets Music Controls show and control what is playing.') }
        : { title: t('Apple Music'), why: t('Song names in Music Controls.') };
    case 'localNetwork':
      return { title: t('Local Network'), why: t('Lets the Starlink page reach your dish. Apple doesn’t let apps read this one, so check it in Settings.') };
    case 'tracking':
      return { title: t('Ad Measurement'), why: t('Tells Meta and TikTok when an ad brought you here. Never your location, rides or messages.') };
  }
}

export function permissionStatusLabel(id: PermissionId, status: PermissionStatus, platform: PermissionPlatform): string {
  switch (status) {
    case 'granted':
      return t('Allowed');
    case 'limited':
      if (id === 'locationAlways') return t('While Using Only');
      if (id === 'preciseLocation') return t('Approximate');
      return t('Partly Allowed');
    case 'denied':
      return t('Off');
    case 'blocked':
      return platform === 'web' ? t('Blocked by Browser') : t('Off in Settings');
    case 'undetermined':
      return t('Not Asked Yet');
    case 'needsFirst':
      return t('Needs Location First');
    case 'unknown':
      return t('Check in Settings');
  }
}
