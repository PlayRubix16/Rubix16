import type { PresenceStatus, PublicProfile } from '../types/account';

export const PRESENCE_HEARTBEAT_MS = 35_000;
export const PRESENCE_STALE_MS = 95_000;

export function resolvePresenceStatus(
  pub: PublicProfile | null | undefined,
  nowMs: number = Date.now()
): PresenceStatus {
  if (!pub || !pub.isOnline) {
    return 'offline';
  }

  if (pub.lastSeen && typeof pub.lastSeen.toMillis === 'function') {
    const ageMs = nowMs - pub.lastSeen.toMillis();
    if (ageMs > PRESENCE_STALE_MS) {
      return 'offline';
    }
  }

  return pub.inGame ? 'ingame' : 'online';
}

export interface PresenceVisualMeta {
  label: string;
  shortLabel: string;
  dotColorClass: string;
  textColorClass: string;
  badgeBgClass: string;
  badgeBorderClass: string;
}

export function getPresenceVisualMeta(status: PresenceStatus): PresenceVisualMeta {
  switch (status) {
    case 'ingame':
      return {
        label: 'In Game · Baseplate',
        shortLabel: 'In Game',
        dotColorClass: 'bg-[#02b757]',
        textColorClass: 'text-[#028a42]',
        badgeBgClass: 'bg-[#eefaf3]',
        badgeBorderClass: 'border-[#b4e4c7]',
      };
    case 'online':
      return {
        label: 'Online',
        shortLabel: 'Online',
        dotColorClass: 'bg-[#00a2ff]',
        textColorClass: 'text-[#0074bd]',
        badgeBgClass: 'bg-[#eef7fd]',
        badgeBorderClass: 'border-[#b9def7]',
      };
    default:
      return {
        label: 'Offline',
        shortLabel: 'Offline',
        dotColorClass: 'bg-[#b8b8b8]',
        textColorClass: 'text-[#757575]',
        badgeBgClass: 'bg-[#f5f6f7]',
        badgeBorderClass: 'border-[#dcdcdc]',
      };
  }
}
