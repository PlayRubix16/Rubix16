import React, { useState } from 'react';
import { Check, Search, UserMinus, UserPlus, X } from 'lucide-react';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CLASSIC_NOOB_COLORS, resolveBodyColors } from '../lib/avatars';
import { getSortedPairId, isRubix16Admin } from '../lib/badges';
import { getPresenceVisualMeta, resolvePresenceStatus } from '../lib/presence';
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from '../lib/validation';
import type {
  BodyColors,
  FriendDisplayEntry,
  FriendRequestRecord,
  PresenceStatus,
  PublicProfile,
  UserProfile,
} from '../types/account';
import { R6AvatarImage } from './R6AvatarImage';
import { AdminBadge } from './AdminBadge';

interface FriendsSectionProps {
  profile: UserProfile;
  friends: FriendDisplayEntry[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  publicProfilesMap: Record<string, PublicProfile>;
  presenceNowMs: number;
}

interface LookupResult {
  uid: string;
  username: string;
  bodyColors: BodyColors;
  presence: PresenceStatus;
}

type FriendsSubTab = 'friends' | 'requests' | 'sent';

export const FriendsSection: React.FC<FriendsSectionProps> = ({
  profile,
  friends,
  incomingRequests,
  outgoingRequests,
  publicProfilesMap,
  presenceNowMs,
}) => {
  const [subTab, setSubTab] = useState<FriendsSubTab>(
    incomingRequests.length > 0 ? 'requests' : 'friends'
  );
  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const getAvatarColors = (uid: string): BodyColors => {
    const pub = publicProfilesMap[uid];
    return pub?.bodyColors ? resolveBodyColors(pub.bodyColors) : CLASSIC_NOOB_COLORS;
  };

  const handleLookupPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionNotice(null);
    setActionError(null);
    setLookupError(null);
    setLookupResult(null);

    const raw = lookupInput.trim();
    if (
      raw.length < USERNAME_MIN_LENGTH ||
      raw.length > USERNAME_MAX_LENGTH ||
      !USERNAME_PATTERN.test(raw)
    ) {
      setLookupError('Enter a valid Rubix16 username (3–20 letters, numbers, or underscores).');
      return;
    }

    const lower = raw.toLowerCase();
    if (lower === profile.usernameLower) {
      setLookupError('That is your own Rubix16 account.');
      return;
    }

    setLookupLoading(true);
    const usernamePath = `usernames/${lower}`;
    try {
      const usernameSnap = await getDoc(doc(db, 'usernames', lower));
      if (!usernameSnap.exists()) {
        setLookupError(`No Rubix16 player named "${raw}" was found.`);
        return;
      }

      const reservation = usernameSnap.data() as { username: string; uid: string };
      let targetColors = CLASSIC_NOOB_COLORS;
      let targetPresence: PresenceStatus = 'offline';
      try {
        const pubSnap = await getDoc(doc(db, 'publicProfiles', reservation.uid));
        if (pubSnap.exists()) {
          const pubData = pubSnap.data() as PublicProfile;
          targetColors = resolveBodyColors(pubData.bodyColors);
          targetPresence = resolvePresenceStatus(pubData, presenceNowMs);
        }
      } catch {
        // Fallback to classic noob colors & offline if target hasn't synced public profile yet
      }

      setLookupResult({
        uid: reservation.uid,
        username: reservation.username,
        bodyColors: targetColors,
        presence: targetPresence,
      });
    } catch (error) {
      setLookupError('Unable to look up player right now. Please try again.');
      handleFirestoreError(error, OperationType.GET, usernamePath);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSendRequest = async (target: LookupResult) => {
    setBusyKey(`send:${target.uid}`);
    setActionNotice(null);
    setActionError(null);

    const reqId = `${profile.uid}_${target.uid}`;
    const reqPath = `friendRequests/${reqId}`;
    const reqRef = doc(db, 'friendRequests', reqId);

    try {
      // If a stale accepted/declined request exists from an earlier friendship, clear it first
      const existingSnap = await getDoc(reqRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as FriendRequestRecord;
        if (existingData.status === 'pending') {
          setActionNotice(`Friend request already sent to ${target.username}.`);
          return;
        }
        await deleteDoc(reqRef);
      }

      await setDoc(reqRef, {
        id: reqId,
        fromUid: profile.uid,
        fromUsername: profile.username,
        toUid: target.uid,
        toUsername: target.username,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setActionNotice(`Friend request sent to ${target.username}!`);
    } catch (error) {
      setActionError('Could not send friend request. Please try again.');
      handleFirestoreError(error, OperationType.CREATE, reqPath);
    } finally {
      setBusyKey(null);
    }
  };

  const handleAcceptRequest = async (req: FriendRequestRecord) => {
    setBusyKey(`accept:${req.id}`);
    setActionNotice(null);
    setActionError(null);

    const pairId = getSortedPairId(req.fromUid, req.toUid);
    const uidA = req.fromUid < req.toUid ? req.fromUid : req.toUid;
    const usernameA = req.fromUid < req.toUid ? req.fromUsername : req.toUsername;
    const uidB = req.fromUid < req.toUid ? req.toUid : req.fromUid;
    const usernameB = req.fromUid < req.toUid ? req.toUsername : req.fromUsername;

    const batch = writeBatch(db);
    const reqRef = doc(db, 'friendRequests', req.id);
    const friendshipRef = doc(db, 'friendships', pairId);

    batch.update(reqRef, {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });

    batch.set(friendshipRef, {
      id: pairId,
      userIds: [uidA, uidB],
      uidA,
      usernameA,
      uidB,
      usernameB,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setActionNotice(`You and ${req.fromUsername} are now Rubix16 friends!`);
    } catch (error) {
      setActionError('Could not accept friend request. Please try again.');
      handleFirestoreError(error, OperationType.WRITE, `friendships/${pairId}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteRequest = async (req: FriendRequestRecord, actionLabel: 'ignored' | 'cancelled') => {
    setBusyKey(`del:${req.id}`);
    setActionNotice(null);
    setActionError(null);

    const reqPath = `friendRequests/${req.id}`;
    try {
      await deleteDoc(doc(db, 'friendRequests', req.id));
      setActionNotice(
        actionLabel === 'ignored'
          ? `Ignored friend request from ${req.fromUsername}.`
          : `Cancelled friend request to ${req.toUsername}.`
      );
    } catch (error) {
      setActionError('Could not update friend request. Please try again.');
      handleFirestoreError(error, OperationType.DELETE, reqPath);
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnfriend = async (friend: FriendDisplayEntry) => {
    setBusyKey(`unfriend:${friend.friendshipId}`);
    setActionNotice(null);
    setActionError(null);

    const friendshipPath = `friendships/${friend.friendshipId}`;
    try {
      await deleteDoc(doc(db, 'friendships', friend.friendshipId));

      // Clean up any historical friendRequest docs between the two players so re-friending works cleanly
      const reqId1 = `${profile.uid}_${friend.uid}`;
      const reqId2 = `${friend.uid}_${profile.uid}`;
      const [s1, s2] = await Promise.all([
        getDoc(doc(db, 'friendRequests', reqId1)),
        getDoc(doc(db, 'friendRequests', reqId2)),
      ]);
      const cleanupOps: Promise<void>[] = [];
      if (s1.exists()) cleanupOps.push(deleteDoc(doc(db, 'friendRequests', reqId1)));
      if (s2.exists()) cleanupOps.push(deleteDoc(doc(db, 'friendRequests', reqId2)));
      if (cleanupOps.length > 0) {
        await Promise.all(cleanupOps);
      }

      setActionNotice(`Removed ${friend.username} from your friends list.`);
    } catch (error) {
      setActionError('Could not remove friend right now. Please try again.');
      handleFirestoreError(error, OperationType.DELETE, friendshipPath);
    } finally {
      setBusyKey(null);
    }
  };

  const getLookupRelationship = (targetUid: string) => {
    if (friends.some((f) => f.uid === targetUid)) {
      return { kind: 'friends' as const };
    }
    const incoming = incomingRequests.find((r) => r.fromUid === targetUid);
    if (incoming) {
      return { kind: 'incoming' as const, request: incoming };
    }
    const outgoing = outgoingRequests.find((r) => r.toUid === targetUid);
    if (outgoing) {
      return { kind: 'outgoing' as const, request: outgoing };
    }
    return { kind: 'none' as const };
  };

  return (
    <div className="space-y-5">
      {/* Classic 2016 Page Title + Find Player Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-[28px] font-light text-[#191919] leading-tight">
          My Friends
        </h1>

        <form
          onSubmit={handleLookupPlayer}
          className="flex items-center gap-2 w-full sm:w-auto"
        >
          <div className="relative flex-1 sm:w-[250px]">
            <label htmlFor="friends-player-search" className="sr-only">
              Find Rubix16 player by username
            </label>
            <input
              id="friends-player-search"
              type="text"
              maxLength={USERNAME_MAX_LENGTH}
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Enter username (e.g. Rubix16)"
              className="w-full h-[36px] pl-3 pr-8 bg-white border border-[#b8b8b8] rounded-[2px] text-[14px] text-[#191919] placeholder:text-[#9a9a9a] focus:border-[#00a2ff] focus:outline-none"
            />
            <Search className="w-4 h-4 text-[#757575] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          <button
            type="submit"
            disabled={lookupLoading}
            className="h-[36px] px-4 bg-[#00a2ff] hover:bg-[#008ce0] disabled:opacity-65 text-white text-[13.5px] font-semibold rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {lookupLoading ? 'Finding...' : 'Find Player'}
          </button>
        </form>
      </div>

      {/* Inline Feedback Banners */}
      {actionNotice && (
        <div className="bg-[#eefaf3] border border-[#b4e4c7] text-[#0b6e35] px-4 py-2.5 rounded-[2px] text-[13.5px] font-medium flex items-center justify-between gap-2">
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            aria-label="Dismiss notice"
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {(actionError || lookupError) && (
        <div
          role="alert"
          className="bg-[#fff2f2] border border-[#f2b8b8] text-[#b81d1d] px-4 py-2.5 rounded-[2px] text-[13.5px] font-medium flex items-center justify-between gap-2"
        >
          <span>{actionError || lookupError}</span>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setLookupError(null);
            }}
            aria-label="Dismiss error"
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Found Player Card Result */}
      {lookupResult && (() => {
        const rel = getLookupRelationship(lookupResult.uid);
        const livePub = publicProfilesMap[lookupResult.uid];
        const livePresence = livePub
          ? resolvePresenceStatus(livePub, presenceNowMs)
          : lookupResult.presence;
        const presenceMeta = getPresenceVisualMeta(livePresence);
        return (
          <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.14)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 border-[#00a2ff]">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <R6AvatarImage
                  bodyColors={lookupResult.bodyColors}
                  mode="headshot"
                  sizePx={160}
                  sizeClass="w-[62px] h-[62px]"
                  alt={lookupResult.username}
                />
                <span
                  title={presenceMeta.label}
                  aria-label={`Status: ${presenceMeta.label}`}
                  className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${presenceMeta.dotColorClass}`}
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[16px] font-semibold text-[#191919] truncate">
                    {lookupResult.username}
                  </span>
                  {isRubix16Admin(lookupResult.username) && <AdminBadge variant="inline" />}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-[12.5px]">
                  <span className="text-[#757575]">@{lookupResult.username}</span>
                  <span aria-hidden="true" className="text-[#c8c8c8]">·</span>
                  <span className={`inline-flex items-center gap-1 font-semibold ${presenceMeta.textColorClass}`}>
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full ${presenceMeta.dotColorClass}`}
                    />
                    <span>{presenceMeta.label}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {rel.kind === 'friends' && (
                <span className="px-3.5 py-1.5 bg-[#eef7fd] border border-[#b9def7] text-[#0074bd] text-[13px] font-semibold rounded-[2px] inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  <span>Friends</span>
                </span>
              )}

              {rel.kind === 'incoming' && (
                <button
                  type="button"
                  disabled={busyKey === `accept:${rel.request.id}`}
                  onClick={() => handleAcceptRequest(rel.request)}
                  className="px-4 py-1.5 bg-[#02b757] hover:bg-[#00a250] disabled:opacity-65 text-white text-[13.5px] font-semibold rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Accept Request</span>
                </button>
              )}

              {rel.kind === 'outgoing' && (
                <button
                  type="button"
                  disabled={busyKey === `del:${rel.request.id}`}
                  onClick={() => handleDeleteRequest(rel.request, 'cancelled')}
                  className="px-4 py-1.5 bg-[#f2f4f5] hover:bg-[#e5e8eb] border border-[#c8ccd0] text-[#393b3d] text-[13.5px] font-semibold rounded-[2px] cursor-pointer"
                >
                  Cancel Request
                </button>
              )}

              {rel.kind === 'none' && (
                <button
                  type="button"
                  disabled={busyKey === `send:${lookupResult.uid}`}
                  onClick={() => handleSendRequest(lookupResult)}
                  className="px-4 py-1.5 bg-[#02b757] hover:bg-[#00a250] disabled:opacity-65 text-white text-[13.5px] font-semibold rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {busyKey === `send:${lookupResult.uid}` ? 'Sending...' : 'Add Friend'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setLookupResult(null)}
                aria-label="Close search result"
                className="p-1.5 text-[#757575] hover:text-[#191919] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </section>
        );
      })()}

      {/* Classic 2016 Full-Width Sub-Tab Strip */}
      <div
        role="tablist"
        aria-label="Friends sections"
        className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] grid grid-cols-3 overflow-hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'friends'}
          onClick={() => setSubTab('friends')}
          className={`py-3 text-[14.5px] font-semibold text-center border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'friends'
              ? 'text-[#191919] border-[#00a2ff]'
              : 'text-[#606266] border-transparent hover:text-[#191919] hover:bg-[#f8f9fa]'
          }`}
        >
          Friends ({friends.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'requests'}
          onClick={() => setSubTab('requests')}
          className={`py-3 text-[14.5px] font-semibold text-center border-b-[3px] transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
            subTab === 'requests'
              ? 'text-[#191919] border-[#00a2ff]'
              : 'text-[#606266] border-transparent hover:text-[#191919] hover:bg-[#f8f9fa]'
          }`}
        >
          <span>Friend Requests</span>
          {incomingRequests.length > 0 && (
            <span className="px-1.5 py-0.5 bg-[#00a2ff] text-white text-[11px] font-bold rounded-[2px] leading-none tabular-nums">
              {incomingRequests.length}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'sent'}
          onClick={() => setSubTab('sent')}
          className={`py-3 text-[14.5px] font-semibold text-center border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'sent'
              ? 'text-[#191919] border-[#00a2ff]'
              : 'text-[#606266] border-transparent hover:text-[#191919] hover:bg-[#f8f9fa]'
          }`}
        >
          Sent ({outgoingRequests.length})
        </button>
      </div>

      {/* Tab Content: Accepted Friends */}
      {subTab === 'friends' && (
        friends.length === 0 ? (
          <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-10 text-center">
            <p className="text-[15.5px] text-[#393b3d] font-medium">
              You don&apos;t have any Rubix16 friends yet.
            </p>
            <p className="mt-1.5 text-[13.5px] text-[#757575]">
              Search for another player&apos;s exact username above to send them a friend request.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {friends.map((friend) => {
              const presenceMeta = getPresenceVisualMeta(friend.presence);
              return (
                <div
                  key={friend.friendshipId}
                  className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <R6AvatarImage
                        bodyColors={friend.bodyColors}
                        mode="headshot"
                        sizePx={160}
                        sizeClass="w-[58px] h-[58px]"
                        alt={friend.username}
                      />
                      <span
                        title={presenceMeta.label}
                        aria-label={`${friend.username} is ${presenceMeta.label}`}
                        className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white ${presenceMeta.dotColorClass}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[15px] font-semibold text-[#191919] truncate">
                          {friend.username}
                        </span>
                        {isRubix16Admin(friend.username) && <AdminBadge variant="inline" />}
                      </div>
                      <div
                        className={`mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold ${presenceMeta.textColorClass}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${presenceMeta.dotColorClass}`}
                        />
                        <span className="truncate">{presenceMeta.label}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyKey === `unfriend:${friend.friendshipId}`}
                    onClick={() => handleUnfriend(friend)}
                    title={`Unfriend ${friend.username}`}
                    className="px-2.5 py-1.5 border border-[#d0d0d0] hover:bg-[#fff5f5] hover:border-[#e6a6a6] hover:text-[#c92a2a] text-[#606266] text-[12.5px] font-semibold rounded-[2px] inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    <span>Unfriend</span>
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Tab Content: Incoming Friend Requests */}
      {subTab === 'requests' && (
        incomingRequests.length === 0 ? (
          <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-10 text-center">
            <p className="text-[15px] text-[#606266]">
              You have no pending friend requests right now.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <R6AvatarImage
                    bodyColors={getAvatarColors(req.fromUid)}
                    mode="headshot"
                    sizePx={160}
                    sizeClass="w-[58px] h-[58px]"
                    alt={req.fromUsername}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[15px] font-semibold text-[#191919] truncate">
                        {req.fromUsername}
                      </span>
                      {isRubix16Admin(req.fromUsername) && <AdminBadge variant="inline" />}
                    </div>
                    <div className="text-[12px] text-[#757575]">
                      Sent you a friend request
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyKey === `accept:${req.id}`}
                    onClick={() => handleAcceptRequest(req)}
                    className="py-1.5 bg-[#02b757] hover:bg-[#00a250] disabled:opacity-65 text-white text-[13px] font-semibold rounded-[2px] transition-colors cursor-pointer"
                  >
                    {busyKey === `accept:${req.id}` ? 'Accepting...' : 'Accept'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `del:${req.id}`}
                    onClick={() => handleDeleteRequest(req, 'ignored')}
                    className="py-1.5 bg-[#f2f4f5] hover:bg-[#e5e8eb] border border-[#c8ccd0] text-[#393b3d] text-[13px] font-semibold rounded-[2px] transition-colors cursor-pointer"
                  >
                    Ignore
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Tab Content: Sent Outgoing Requests */}
      {subTab === 'sent' && (
        outgoingRequests.length === 0 ? (
          <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-10 text-center">
            <p className="text-[15px] text-[#606266]">
              No pending outgoing friend requests.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {outgoingRequests.map((req) => (
              <div
                key={req.id}
                className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <R6AvatarImage
                    bodyColors={getAvatarColors(req.toUid)}
                    mode="headshot"
                    sizePx={160}
                    sizeClass="w-[54px] h-[54px]"
                    alt={req.toUsername}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[15px] font-semibold text-[#191919] truncate">
                        {req.toUsername}
                      </span>
                      {isRubix16Admin(req.toUsername) && <AdminBadge variant="inline" />}
                    </div>
                    <div className="text-[12px] text-[#757575]">Pending...</div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyKey === `del:${req.id}`}
                  onClick={() => handleDeleteRequest(req, 'cancelled')}
                  className="px-3 py-1.5 bg-[#f2f4f5] hover:bg-[#e5e8eb] border border-[#c8ccd0] text-[#393b3d] text-[12.5px] font-semibold rounded-[2px] cursor-pointer shrink-0"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};
