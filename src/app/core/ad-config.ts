/**
 * Quiet monetisation configuration.
 *
 * Sponsorship is opt-in via a query flag or localStorage, and the slot is an
 * ordinary link that no ad network SDK needs to read the camera, photo or face.
 * Set ETHICALADS_PUBLISHER in the deploy environment once approved, or keep
 * the direct sponsor link as the permanent, tracker-free fallback.
 */
export interface SponsorAd {
  label: string;
  title: string;
  description: string;
  href: string;
  cta: string;
}

export const ETHICALADS_PUBLISHER =
  (globalThis as { ETHICALADS_PUBLISHER?: string }).ETHICALADS_PUBLISHER ?? '';

export const ETHICALADS_SCRIPT = 'https://cdn.ethicalads.io/ethical-ad-client.js';

export const DIRECT_SPONSOR: SponsorAd = {
  label: 'Sponsor',
  title: 'Keep Santa-ify Me! free',
  description: 'A small, hand-picked message helps keep this little project alive.',
  href: 'https://santify.me/sponsor',
  cta: 'Find out more',
};
