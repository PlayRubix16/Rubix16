/**
 * Phase 0 TDD Specification Tests for Rubix16 Firestore Security Rules.
 * Verifies the "Dirty Dozen" adversarial payloads are rejected (PERMISSION_DENIED)
 * across /users, /publicProfiles, /usernames, /friendRequests, /friendships, and /games.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorUid: string;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Shadow Ghost Field on UserProfile (isAdmin injection)',
    collectionPath: 'users/userA',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: { uid: 'userA', username: 'PlayerA', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII Read on /users/{userId}',
    collectionPath: 'users/userA',
    operation: 'get',
    actorUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Bulk Scraping List on /publicProfiles',
    collectionPath: 'publicProfiles',
    operation: 'list',
    actorUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Spoofed fromUsername on /friendRequests',
    collectionPath: 'friendRequests/userA_userB',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      id: 'userA_userB',
      fromUid: 'userA',
      fromUsername: 'Rubix16',
      toUid: 'userB',
      toUsername: 'PlayerB',
      status: 'pending',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Self-Friend Request Attack',
    collectionPath: 'friendRequests/userA_userA',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      id: 'userA_userA',
      fromUid: 'userA',
      fromUsername: 'PlayerA',
      toUid: 'userA',
      toUsername: 'PlayerA',
      status: 'pending',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Pre-Accepted Friend Request on Create',
    collectionPath: 'friendRequests/userA_userB',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      id: 'userA_userB',
      fromUid: 'userA',
      fromUsername: 'PlayerA',
      toUid: 'userB',
      toUsername: 'PlayerB',
      status: 'accepted',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned Accept without Atomic Friendship Creation',
    collectionPath: 'friendRequests/userA_userB',
    operation: 'update',
    actorUid: 'userB',
    emailVerified: true,
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Forced Unsolicited Friendship Creation',
    collectionPath: 'friendships/userA_userB',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      id: 'userA_userB',
      userIds: ['userA', 'userB'],
      uidA: 'userA',
      usernameA: 'PlayerA',
      uidB: 'userB',
      usernameB: 'PlayerB',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Studio Game Creator Spoofing on /games',
    collectionPath: 'games/game_spoof',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      id: 'game_spoof',
      creatorUid: 'userB',
      creatorUsername: 'Rubix16',
      title: 'Fake Official Game',
      description: 'Spoof attempt',
      isPublished: true,
      visits: 0,
      bricks: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Studio Game SVG XSS Icon Injection on /games',
    collectionPath: 'games/game_xss',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      id: 'game_xss',
      creatorUid: 'userA',
      creatorUsername: 'PlayerA',
      title: 'Bad Icon',
      description: '',
      iconDataUrl: 'data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4=',
      thumbnailDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      isPublished: true,
      visits: 0,
      bricks: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Studio Game Cross-User Edit on /games',
    collectionPath: 'games/game_userA',
    operation: 'update',
    actorUid: 'userB',
    emailVerified: true,
    payload: { title: 'Hijacked Title' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Studio Game Visit Counter Inflation (+9999 instead of +1)',
    collectionPath: 'games/game_userA',
    operation: 'update',
    actorUid: 'userB',
    emailVerified: true,
    payload: { visits: 9999 },
    expected: 'PERMISSION_DENIED',
  },
];
