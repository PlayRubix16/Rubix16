# Rubix16 Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Owner-Isolated Private Profiles (`/users/{userId}`)**: Private account fields (`birthdayMonth`, `birthdayDay`, `birthdayYear`, `robux`, `tix`) can only be read by `request.auth.uid == userId` or verified admin. List queries are strictly forbidden.
2. **Split Public Avatar Cards & Presence (`/publicProfiles/{userId}`)**: Contains strictly non-PII fields (`uid`, `username`, `usernameLower`, `bodyColors`, `isOnline`, `inGame`, `lastSeen`, `updatedAt`). `get` is permitted for signed-in users; `list` is forbidden to prevent scraping. Owners can only create/update their own card matching their verified `/users/{uid}` username.
3. **Username Uniqueness Index (`/usernames/{usernameLower}`)**: `get`-only lookup (`list: false`), atomic batch creation with `/users/{uid}`, immutable after claim.
4. **Directed Friend Requests (`/friendRequests/{requestId}`)**:
   - Deterministic ID `fromUid + '_' + toUid`.
   - `fromUid == request.auth.uid`, `fromUid != toUid`, initial `status == 'pending'`.
   - Sender and target usernames/UIDs are verified against `/users/{fromUid}` and `/usernames/{toUsername.lower()}` on create.
   - Only `toUid` can accept or decline a pending request (`affectedKeys().hasOnly(['status', 'updatedAt'])`).
   - Terminal state locking: once `status != 'pending'`, no further updates are permitted.
   - Atomicity guarantee: accepting a request MUST atomically create the corresponding `/friendships/{sortedPairId}` document in the same batch (`existsAfter`).
   - List queries strictly enforce `resource.data.fromUid == request.auth.uid || resource.data.toUid == request.auth.uid`.
5. **Mutual Friendships (`/friendships/{friendshipId}`)**:
   - Deterministic sorted pair ID `uidA + '_' + uidB` where `uidA < uidB` and `userIds == [uidA, uidB]` (strict size 2 array guard).
   - Can ONLY be created atomically alongside accepting a valid pending `/friendRequests/{otherUid}_{myUid}` addressed to `request.auth.uid`.
   - Immutable after creation (`update: false`). Either participant may unfriend via `delete`.
   - List queries strictly enforce `request.auth.uid in resource.data.userIds`.
6. **Admin RBAC (`/admins/{userId}`)**: Locked client read/write; `isAdmin()` verifies `email_verified == true` and `/admins/{uid}`, verified runtime admin email, or immutable `users/{uid}.usernameLower == 'rubix16'`.
7. **Published Studio Games (`/games/{gameId}`)**:
   - `creatorUid == request.auth.uid` and `creatorUsername == get(/users/{uid}).data.username` on create; `visits == 0`; `createdAt == request.time`; `updatedAt == request.time`.
   - Strict schema validation (`hasAll` + `hasOnly`), bounded `title` (`1..50`), `description` (`<= 500`), image-only data URL prefix checks with strict size caps (`iconDataUrl <= 120000`, `thumbnailDataUrl <= 180000`), and bounded `bricks` array (`<= 120` with validated element shape).
   - List queries strictly enforce `resource.data.isPublished == true || resource.data.creatorUid == request.auth.uid` (no blanket reads).
   - Updates partitioned into: Creator edit (immutable `creatorUid`/`creatorUsername`/`createdAt`/`visits`), published visit increment (`visits == existing().visits + 1` only), or Admin override.
   - Delete allowed only for `creatorUid == request.auth.uid` or Admin.
8. **Classic Game Global Stats (`/classicGames/{classicId}`)**:
   - Strictly keyed to built-in `'baseplate'` with `get`-only reads (`list: false`) for signed-in players.
   - Initial create bounded to at most 1 total initial interaction (`visits + favoritesCount + likesCount + dislikesCount <= 1`).
   - Action-partitioned updates allow `+1` visit increments or `+/-1` favorite/vote counter adjustments with server timestamp `updatedAt == request.time`.
9. **Client Launch Tickets (`/launchTickets/{ticketId}`)**:
   - Strictly keyed by >=20-char random capability ID (`list: false`, no PII fields).
   - Created only by verified signed-in users matching their verified `/users/{uid}` username with `used == false`.
   - Terminal single-use redemption: `used` may only transition `false -> true` once while all payload fields remain immutable.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Shadow Ghost Field on UserProfile**: Creating `/users/u1` with an extra `isAdmin: true` field.
2. **PII Cross-User Read**: User `u2` calling `get` on `/users/u1`.
3. **Public Profile List Scraping**: User `u2` calling `list` on `/publicProfiles`.
4. **Username Spoofing on Friend Request**: User `u1` creating `/friendRequests/u1_u2` with `fromUsername: "Rubix16"` when `/users/u1` has `username: "Noob123"`.
5. **Self-Friending Attack**: User `u1` creating `/friendRequests/u1_u1` with `fromUid == toUid`.
6. **Pre-Accepted Friend Request**: User `u1` creating `/friendRequests/u1_u2` with `status: "accepted"` directly.
7. **Orphaned Accept (Missing Friendship Batch)**: User `u2` updating `/friendRequests/u1_u2` to `accepted` WITHOUT creating `/friendships/u1_u2` in the same batch.
8. **Forced Unsolicited Friendship**: User `u1` creating `/friendships/u1_u2` directly without a pending friend request from `u2` being accepted.
9. **Studio Game Creator Spoofing**: User `u1` creating `/games/g1` with `creatorUsername: "Rubix16"` or `creatorUid: "u2"`.
10. **Studio Game XSS / Oversized Icon Injection**: User `u1` creating `/games/g1` with `iconDataUrl: "data:image/svg+xml;base64,..."` or `bricks.size() == 150`.
11. **Studio Game Cross-User Edit**: User `u2` updating `title` or `bricks` of `/games/g1` owned by `u1`.
12. **Studio Game Visit Inflation**: User `u2` updating `/games/g1` setting `visits: existing.visits + 9999` instead of `+ 1`.
