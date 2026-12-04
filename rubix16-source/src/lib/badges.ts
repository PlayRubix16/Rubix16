export const OFFICIAL_ADMIN_USERNAME_LOWER = 'rubix16';

/**
 * Returns true strictly for the official Rubix16 administrator account.
 */
export function isRubix16Admin(username: string | null | undefined): boolean {
  if (!username) return false;
  return username.trim().toLowerCase() === OFFICIAL_ADMIN_USERNAME_LOWER;
}

export function getSortedPairId(uid1: string, uid2: string): string {
  return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
}
