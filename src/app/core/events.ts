import { CHARACTERS } from './accessory-catalog';

// Shared client/edge allowlist. No free-form values, IDs or session fields.
export const events = [
  'selfie_start', 'group_start', 'photo_start', 'permission_denied',
  'tracking_error', 'no_face', 'generated', 'download',
  'photo_shared', 'website_shared', 'link_copied',
  'photo_share_failed', 'photo_share_unavailable', 'photo_share_cancelled',
  ...CHARACTERS.map(({ id }) => `look_${id}` as const),
] as const;

export function count(event: typeof events[number]): void {
  if (!events.includes(event) || navigator.doNotTrack === '1' ||
      ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl)) return;
  void fetch('/events', {
    method: 'POST',
    headers: { 'X-Santify-Event': event },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    mode: 'same-origin',
    redirect: 'error',
    keepalive: true,
  }).catch(() => { /* Offline use is expected. Never queue or retry. */ });
}
