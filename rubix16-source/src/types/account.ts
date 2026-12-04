import type { Timestamp } from 'firebase/firestore';

export type GenderOption = 'female' | 'male' | 'unspecified';

export type PresenceStatus = 'online' | 'ingame' | 'offline';

export type BodyPartKey =
  | 'head'
  | 'torso'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg';

export interface BodyColors {
  head: string;
  torso: string;
  leftArm: string;
  rightArm: string;
  leftLeg: string;
  rightLeg: string;
}

export type MonthOption =
  | 'Jan'
  | 'Feb'
  | 'Mar'
  | 'Apr'
  | 'May'
  | 'Jun'
  | 'Jul'
  | 'Aug'
  | 'Sep'
  | 'Oct'
  | 'Nov'
  | 'Dec';

export interface UserProfile {
  uid: string;
  username: string;
  usernameLower: string;
  birthdayMonth: MonthOption;
  birthdayDay: number;
  birthdayYear: number;
  gender: GenderOption;
  /** Stored as `robux` in Firestore for backward compatibility; displayed as Bricks in Rubix16 UI */
  robux: number;
  tix: number;
  blurb: string;
  bodyColors?: BodyColors;
  joinDate: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PublicProfile {
  uid: string;
  username: string;
  usernameLower: string;
  bodyColors: BodyColors;
  isOnline?: boolean;
  inGame?: boolean;
  lastSeen?: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  toUid: string;
  toUsername: string;
  status: FriendRequestStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FriendshipRecord {
  id: string;
  userIds: [string, string];
  uidA: string;
  usernameA: string;
  uidB: string;
  usernameB: string;
  createdAt: Timestamp | null;
}

export interface FriendDisplayEntry {
  friendshipId: string;
  uid: string;
  username: string;
  bodyColors: BodyColors;
  presence: PresenceStatus;
}

export interface SignupFormData {
  month: MonthOption | '';
  day: string;
  year: string;
  username: string;
  password: string;
  gender: GenderOption;
}
