/** Lengths of a guest's text fields (site_guests, 20261225090000). Client-safe. */
export const GUEST_LIMITS = {
  full_name: 200, nickname: 100, company: 200, profession: 200, phone: 50, social_media: 200, notes: 2000,
} as const;
