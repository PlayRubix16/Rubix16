import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Backpack,
  Hammer,
  Home,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Play,
  Search,
  Settings,
  Shield,
  User as UserIcon,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CLASSIC_NOOB_COLORS, resolveBodyColors } from '../lib/avatars';
import { isRubix16Admin } from '../lib/badges';
import {
  getPresenceVisualMeta,
  PRESENCE_HEARTBEAT_MS,
  resolvePresenceStatus,
} from '../lib/presence';
import { BLURB_MAX_LENGTH, sanitizeBlurb } from '../lib/validation';
import type {
  BodyColors,
  FriendDisplayEntry,
  FriendRequestRecord,
  FriendshipRecord,
  PresenceStatus,
  PublicProfile,
  UserProfile,
} from '../types/account';
import type {
  ClassicGameStatsRecord,
  PublishedGameRecord,
  StudioBrick,
} from '../types/studio';
import { STUDIO_BASEPLATE_ID } from '../types/studio';
import { Rubix16Logo } from './Rubix16Logo';
import { R6AvatarImage } from './R6AvatarImage';
import { ProfileView } from './ProfileView';
import { CharacterEditor } from './CharacterEditor';
import { FriendsSection } from './FriendsSection';
import { AdminBadge } from './AdminBadge';
import { AdminPanel, BrickCurrencyIcon, TixCurrencyIcon } from './AdminPanel';
import {
  BaseplateGameCard,
  GamesSection,
  PublishedGameCard,
  type BaseplateGameState,
} from './GamesSection';
import { BaseplatePlayer } from './BaseplatePlayer';
import { StudioEditor } from './StudioEditor';

type AppSection =
  | 'home'
  | 'profile'
  | 'messages'
  | 'friends'
  | 'character'
  | 'inventory'
  | 'trade'
  | 'groups'
  | 'forum'
  | 'blog'
  | 'games'
  | 'game_detail'
  | 'catalog'
  | 'develop'
  | 'bricks'
  | 'admin';

interface HomeDashboardProps {
  profile: UserProfile;
  userEmail?: string | null;
  onLogout: () => Promise<void>;
}

const ADMIN_RUNTIME_EMAIL = 'andrewseguya9@gmail.com';

const SIDEBAR_ITEMS: {
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'messages', label: 'Messages', icon: Mail },
  { id: 'friends', label: 'Friends', icon: Users },
  { id: 'character', label: 'Character', icon: UserCheck },
  { id: 'develop', label: 'Studio', icon: Hammer },
  { id: 'inventory', label: 'Inventory', icon: Backpack },
  { id: 'trade', label: 'Trade', icon: ArrowLeftRight },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'forum', label: 'Forum', icon: MessageSquare },
  { id: 'blog', label: 'Blog', icon: Megaphone },
];

const TOP_NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'games', label: 'Games' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'develop', label: 'Develop' },
  { id: 'bricks', label: 'Bricks' },
];

interface LocalBaseplatePrefs {
  favorited: boolean;
  following: boolean;
  vote: 'up' | 'down' | null;
  hasPlayed: boolean;
}

interface SharedBaseplateStats {
  visits: number;
  favoritesCount: number;
  likesCount: number;
  dislikesCount: number;
}

const DEFAULT_LOCAL_BASEPLATE_PREFS: LocalBaseplatePrefs = {
  favorited: false,
  following: false,
  vote: null,
  hasPlayed: false,
};

const DEFAULT_SHARED_BASEPLATE_STATS: SharedBaseplateStats = {
  visits: 0,
  favoritesCount: 0,
  likesCount: 0,
  dislikesCount: 0,
};

function loadLocalBaseplatePrefs(uid: string): LocalBaseplatePrefs {
  try {
    const raw = window.localStorage.getItem(`rubix16_baseplate_state_${uid}`);
    if (!raw) return DEFAULT_LOCAL_BASEPLATE_PREFS;
    const parsed = JSON.parse(raw) as Partial<LocalBaseplatePrefs>;
    return {
      favorited: Boolean(parsed.favorited),
      following: Boolean(parsed.following),
      vote: parsed.vote === 'up' || parsed.vote === 'down' ? parsed.vote : null,
      hasPlayed: Boolean(parsed.hasPlayed),
    };
  } catch {
    return DEFAULT_LOCAL_BASEPLATE_PREFS;
  }
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  profile,
  userEmail,
  onLogout,
}) => {
  const [activeSection, setActiveSection] = useState<AppSection>('home');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');

  const [activePlaySession, setActivePlaySession] = useState<{
    title: string;
    creatorUsername: string;
    bricks?: StudioBrick[];
    customBaseplate?: boolean;
  } | null>(null);
  const isPlayingBaseplate = activePlaySession !== null;
  const [localBaseplatePrefs, setLocalBaseplatePrefs] = useState<LocalBaseplatePrefs>(() =>
    loadLocalBaseplatePrefs(profile.uid)
  );
  const [sharedBaseplateStats, setSharedBaseplateStats] = useState<SharedBaseplateStats>(
    DEFAULT_SHARED_BASEPLATE_STATS
  );
  const gameState = useMemo<BaseplateGameState>(
    () => ({
      ...localBaseplatePrefs,
      ...sharedBaseplateStats,
    }),
    [localBaseplatePrefs, sharedBaseplateStats]
  );
  const [publishedGames, setPublishedGames] = useState<PublishedGameRecord[]>([]);
  const [selectedPublishedGameId, setSelectedPublishedGameId] = useState<string | null>(null);
  const [editingStudioGame, setEditingStudioGame] = useState<PublishedGameRecord | null>(null);

  const [blurbDraft, setBlurbDraft] = useState<string>(profile.blurb);
  const [savingBlurb, setSavingBlurb] = useState(false);
  const [savingColors, setSavingColors] = useState(false);
  const [optimisticColors, setOptimisticColors] = useState<BodyColors | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);

  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestRecord[]>([]);
  const [publicProfilesMap, setPublicProfilesMap] = useState<Record<string, PublicProfile>>({});
  const [myPublicProfile, setMyPublicProfile] = useState<PublicProfile | null>(null);
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());

  const settingsMenuRef = useRef<HTMLDivElement | null>(null);
  const isAdminPlayer = isRubix16Admin(profile.username);
  const canAccessAdminPanel =
    isAdminPlayer || userEmail?.toLowerCase() === ADMIN_RUNTIME_EMAIL;

  useEffect(() => {
    setBlurbDraft(profile.blurb);
  }, [profile.blurb]);

  useEffect(() => {
    setLocalBaseplatePrefs(loadLocalBaseplatePrefs(profile.uid));
  }, [profile.uid]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        `rubix16_baseplate_state_${profile.uid}`,
        JSON.stringify(localBaseplatePrefs)
      );
    } catch {
      // Ignore storage errors
    }
  }, [profile.uid, localBaseplatePrefs]);

  useEffect(() => {
    if (profile.bodyColors) {
      setOptimisticColors(null);
    }
  }, [profile.bodyColors]);

  // Periodic local clock tick so stale presence sessions transition to Offline cleanly
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPresenceNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Subscribe to current player's own publicProfiles doc for live status badge
  useEffect(() => {
    const pubRef = doc(db, 'publicProfiles', profile.uid);
    const unsubscribe = onSnapshot(
      pubRef,
      (snap) => {
        if (snap.exists()) {
          setMyPublicProfile(snap.data() as PublicProfile);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `publicProfiles/${profile.uid}`);
      }
    );
    return () => unsubscribe();
  }, [profile.uid]);

  // Real-time presence heartbeat & active session tracking on /publicProfiles/{uid}
  useEffect(() => {
    const pubRef = doc(db, 'publicProfiles', profile.uid);
    const pubPath = `publicProfiles/${profile.uid}`;
    let cancelled = false;
    let docReady = false;

    const writePresence = async (online: boolean, inGame: boolean) => {
      if (cancelled && online) return;
      try {
        if (!docReady) {
          const snap = await getDoc(pubRef);
          if (!snap.exists()) {
            await setDoc(pubRef, {
              uid: profile.uid,
              username: profile.username,
              usernameLower: profile.usernameLower,
              bodyColors: resolveBodyColors(profile.bodyColors),
              isOnline: online,
              inGame,
              lastSeen: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            docReady = true;
            return;
          }
          docReady = true;
        }
        await updateDoc(pubRef, {
          isOnline: online,
          inGame,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!cancelled && online) {
          handleFirestoreError(error, OperationType.WRITE, pubPath);
        }
      }
    };

    void writePresence(true, isPlayingBaseplate);

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void writePresence(true, isPlayingBaseplate);
      }
    }, PRESENCE_HEARTBEAT_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void writePresence(true, isPlayingBaseplate);
      }
    };

    const handlePageHide = () => {
      void updateDoc(pubRef, {
        isOnline: false,
        inGame: false,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Best-effort offline signal on page unload
      });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      cancelled = true;
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [profile.uid, profile.username, profile.usernameLower, isPlayingBaseplate]);

  // Subscribe to accepted friendships + pending incoming/outgoing friend requests
  useEffect(() => {
    const friendshipsQuery = query(
      collection(db, 'friendships'),
      where('userIds', 'array-contains', profile.uid)
    );
    const incomingQuery = query(
      collection(db, 'friendRequests'),
      where('toUid', '==', profile.uid),
      where('status', '==', 'pending')
    );
    const outgoingQuery = query(
      collection(db, 'friendRequests'),
      where('fromUid', '==', profile.uid),
      where('status', '==', 'pending')
    );

    const unsubFriends = onSnapshot(
      friendshipsQuery,
      (snap) => {
        setFriendships(snap.docs.map((d) => d.data() as FriendshipRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'friendships');
      }
    );

    const unsubIncoming = onSnapshot(
      incomingQuery,
      (snap) => {
        setIncomingRequests(snap.docs.map((d) => d.data() as FriendRequestRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'friendRequests');
      }
    );

    const unsubOutgoing = onSnapshot(
      outgoingQuery,
      (snap) => {
        setOutgoingRequests(snap.docs.map((d) => d.data() as FriendRequestRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'friendRequests');
      }
    );

    return () => {
      unsubFriends();
      unsubIncoming();
      unsubOutgoing();
    };
  }, [profile.uid]);

  // Real-time subscription to published Rubix16 Studio games (/games)
  useEffect(() => {
    const gamesQuery = query(
      collection(db, 'games'),
      where('isPublished', '==', true)
    );
    const unsubGames = onSnapshot(
      gamesQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as PublishedGameRecord)
          .sort((a, b) => {
            const ta = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
            const tb = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setPublishedGames(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'games');
      }
    );
    return () => unsubGames();
  }, []);

  // Real-time subscription to shared classic Baseplate global visits/favorites/votes (/classicGames/baseplate)
  useEffect(() => {
    const classicRef = doc(db, 'classicGames', 'baseplate');
    const unsubClassic = onSnapshot(
      classicRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<ClassicGameStatsRecord>;
          setSharedBaseplateStats({
            visits: typeof data.visits === 'number' && data.visits >= 0 ? data.visits : 0,
            favoritesCount:
              typeof data.favoritesCount === 'number' && data.favoritesCount >= 0
                ? data.favoritesCount
                : 0,
            likesCount:
              typeof data.likesCount === 'number' && data.likesCount >= 0 ? data.likesCount : 0,
            dislikesCount:
              typeof data.dislikesCount === 'number' && data.dislikesCount >= 0
                ? data.dislikesCount
                : 0,
          });
        } else {
          setSharedBaseplateStats(DEFAULT_SHARED_BASEPLATE_STATS);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'classicGames/baseplate');
      }
    );
    return () => unsubClassic();
  }, []);

  const myPublishedGames = useMemo(
    () => publishedGames.filter((g) => g.creatorUid === profile.uid),
    [publishedGames, profile.uid]
  );

  const selectedPublishedGame = useMemo(
    () =>
      selectedPublishedGameId
        ? publishedGames.find((g) => g.id === selectedPublishedGameId) ?? null
        : null,
    [publishedGames, selectedPublishedGameId]
  );

  // Real-time per-friend onSnapshot listeners on /publicProfiles/{friendUid} for live Online/Offline status
  const friendUidsKey = useMemo(() => {
    const ids = friendships
      .map((f) => (f.uidA === profile.uid ? f.uidB : f.uidA))
      .sort();
    return ids.join(',');
  }, [friendships, profile.uid]);

  useEffect(() => {
    if (!friendUidsKey) return;
    const friendUids = friendUidsKey.split(',').filter(Boolean);
    const unsubs: Unsubscribe[] = friendUids.map((uid) =>
      onSnapshot(
        doc(db, 'publicProfiles', uid),
        (snap) => {
          if (snap.exists()) {
            const pubData = snap.data() as PublicProfile;
            setPublicProfilesMap((prev) => ({ ...prev, [uid]: pubData }));
          }
        },
        () => {
          // Gracefully keep existing avatar/offline fallback if listener encounters error
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [friendUidsKey]);

  // Fetch non-PII public avatar colors for pending incoming/outgoing friend requesters
  useEffect(() => {
    const uids = new Set<string>();
    incomingRequests.forEach((r) => uids.add(r.fromUid));
    outgoingRequests.forEach((r) => uids.add(r.toUid));

    const missing = Array.from(uids).filter((uid) => !publicProfilesMap[uid]);
    if (missing.length === 0) return;

    let cancelled = false;
    const loadMissing = async () => {
      const updates: Record<string, PublicProfile> = {};
      await Promise.all(
        missing.map(async (uid) => {
          try {
            const snap = await getDoc(doc(db, 'publicProfiles', uid));
            if (snap.exists()) {
              updates[uid] = snap.data() as PublicProfile;
            }
          } catch {
            // Gracefully fall back to default classic noob colors if unavailable
          }
        })
      );
      if (!cancelled && Object.keys(updates).length > 0) {
        setPublicProfilesMap((prev) => ({ ...prev, ...updates }));
      }
    };

    void loadMissing();
    return () => {
      cancelled = true;
    };
  }, [incomingRequests, outgoingRequests, publicProfilesMap]);

  const myPresenceStatus: PresenceStatus = useMemo(() => {
    if (isPlayingBaseplate) return 'ingame';
    if (!myPublicProfile) return 'online';
    return resolvePresenceStatus(myPublicProfile, presenceNowMs);
  }, [isPlayingBaseplate, myPublicProfile, presenceNowMs]);

  const friendsList = useMemo<FriendDisplayEntry[]>(() => {
    const statusOrder: Record<PresenceStatus, number> = {
      ingame: 0,
      online: 1,
      offline: 2,
    };
    return friendships
      .map((f) => {
        const isA = f.uidA === profile.uid;
        const otherUid = isA ? f.uidB : f.uidA;
        const otherUsername = isA ? f.usernameB : f.usernameA;
        const pub = publicProfilesMap[otherUid];
        return {
          friendshipId: f.id,
          uid: otherUid,
          username: otherUsername,
          bodyColors: pub?.bodyColors ? resolveBodyColors(pub.bodyColors) : CLASSIC_NOOB_COLORS,
          presence: resolvePresenceStatus(pub, presenceNowMs),
        };
      })
      .sort((a, b) => {
        const orderDiff = statusOrder[a.presence] - statusOrder[b.presence];
        return orderDiff !== 0 ? orderDiff : a.username.localeCompare(b.username);
      });
  }, [friendships, profile.uid, publicProfilesMap, presenceNowMs]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        settingsMenuRef.current &&
        !settingsMenuRef.current.contains(event.target as Node)
      ) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const bodyColors = useMemo(
    () => resolveBodyColors(optimisticColors ?? profile.bodyColors),
    [optimisticColors, profile.bodyColors]
  );

  const joinDateLabel = profile.joinDate
    ? profile.joinDate.toDate().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Today';

  const handleNavigate = (section: AppSection) => {
    setActiveSection(section);
    setMobileDrawerOpen(false);
    setSettingsOpen(false);
    if (section !== 'games') {
      setSubmittedSearch('');
    }
    setStatusFeedback(null);
    setErrorFeedback(null);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchQuery.trim();
    setSubmittedSearch(cleaned);
    setActiveSection('games');
  };

  const startClientLaunchFlow = (game: PublishedGameRecord | null) => {
    const title = game ? game.title : 'Baseplate';
    const creatorUsername = game ? game.creatorUsername : 'Rubix16';
    const bricks = game ? game.bricks : undefined;
    const customBaseplate = game
      ? Boolean(game.customBaseplate) ||
        game.bricks.some((b) => b.id === STUDIO_BASEPLATE_ID)
      : false;

    setActivePlaySession({ title, creatorUsername, bricks, customBaseplate });
  };

  const handlePlayBaseplate = () => {
    setLocalBaseplatePrefs((prev) => ({
      ...prev,
      hasPlayed: true,
    }));

    const classicRef = doc(db, 'classicGames', 'baseplate');
    void runTransaction(db, async (tx) => {
      const snap = await tx.get(classicRef);
      if (!snap.exists()) {
        tx.set(classicRef, {
          id: 'baseplate',
          visits: 1,
          favoritesCount: 0,
          likesCount: 0,
          dislikesCount: 0,
          updatedAt: serverTimestamp(),
        });
      } else {
        const curVisits = Number(snap.data()?.visits) || 0;
        tx.update(classicRef, {
          visits: curVisits + 1,
          updatedAt: serverTimestamp(),
        });
      }
    }).catch((err) => {
      console.error('Failed to increment Baseplate visits:', err);
    });

    startClientLaunchFlow(null);
  };

  const handleToggleBaseplateFavorite = () => {
    const nextFavorited = !localBaseplatePrefs.favorited;
    setLocalBaseplatePrefs((prev) => ({ ...prev, favorited: nextFavorited }));

    const classicRef = doc(db, 'classicGames', 'baseplate');
    void runTransaction(db, async (tx) => {
      const snap = await tx.get(classicRef);
      if (!snap.exists()) {
        tx.set(classicRef, {
          id: 'baseplate',
          visits: 0,
          favoritesCount: nextFavorited ? 1 : 0,
          likesCount: 0,
          dislikesCount: 0,
          updatedAt: serverTimestamp(),
        });
      } else {
        const curFavs = Number(snap.data()?.favoritesCount) || 0;
        tx.update(classicRef, {
          favoritesCount: nextFavorited ? curFavs + 1 : Math.max(0, curFavs - 1),
          updatedAt: serverTimestamp(),
        });
      }
    }).catch((err) => {
      console.error('Failed to update Baseplate favorites:', err);
    });
  };

  const handleSetBaseplateVote = (vote: 'up' | 'down') => {
    const prevVote = localBaseplatePrefs.vote;
    const nextVote = prevVote === vote ? null : vote;
    setLocalBaseplatePrefs((prev) => ({ ...prev, vote: nextVote }));

    const likeDelta = (nextVote === 'up' ? 1 : 0) - (prevVote === 'up' ? 1 : 0);
    const dislikeDelta = (nextVote === 'down' ? 1 : 0) - (prevVote === 'down' ? 1 : 0);
    if (likeDelta === 0 && dislikeDelta === 0) return;

    const classicRef = doc(db, 'classicGames', 'baseplate');
    void runTransaction(db, async (tx) => {
      const snap = await tx.get(classicRef);
      if (!snap.exists()) {
        tx.set(classicRef, {
          id: 'baseplate',
          visits: 0,
          favoritesCount: 0,
          likesCount: nextVote === 'up' ? 1 : 0,
          dislikesCount: nextVote === 'down' ? 1 : 0,
          updatedAt: serverTimestamp(),
        });
      } else {
        const curLikes = Number(snap.data()?.likesCount) || 0;
        const curDislikes = Number(snap.data()?.dislikesCount) || 0;
        tx.update(classicRef, {
          likesCount: Math.max(0, curLikes + likeDelta),
          dislikesCount: Math.max(0, curDislikes + dislikeDelta),
          updatedAt: serverTimestamp(),
        });
      }
    }).catch((err) => {
      console.error('Failed to update Baseplate votes:', err);
    });
  };

  const handlePlayPublishedGame = (game: PublishedGameRecord) => {
    // Atomic server-side +1 visit increment shared across all players
    void updateDoc(doc(db, 'games', game.id), {
      visits: increment(1),
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.error('Failed to increment published game visits:', err);
    });

    startClientLaunchFlow(game);
  };

  const handlePlayTestStudio = (
    title: string,
    bricks: StudioBrick[],
    customBaseplate: boolean
  ) => {
    setActivePlaySession({
      title: title || 'Studio Test',
      creatorUsername: profile.username,
      bricks,
      customBaseplate,
    });
  };

  const handleOpenBaseplateDetail = () => {
    setSelectedPublishedGameId(null);
    handleNavigate('game_detail');
  };

  const handleOpenPublishedGameDetail = (game: PublishedGameRecord) => {
    setSelectedPublishedGameId(game.id);
    handleNavigate('game_detail');
  };

  const handleEditPublishedGame = (game: PublishedGameRecord) => {
    setEditingStudioGame(game);
    handleNavigate('develop');
  };

  const handleDeletePublishedGame = async (game: PublishedGameRecord) => {
    const docPath = `games/${game.id}`;
    try {
      await deleteDoc(doc(db, 'games', game.id));
      if (selectedPublishedGameId === game.id) {
        setSelectedPublishedGameId(null);
      }
      if (editingStudioGame?.id === game.id) {
        setEditingStudioGame(null);
      }
      handleNavigate('games');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  };

  const saveBlurbToFirestore = async (nextBlurb: string): Promise<void> => {
    setSavingBlurb(true);
    setStatusFeedback(null);
    setErrorFeedback(null);

    const clean = sanitizeBlurb(nextBlurb);
    const docPath = `users/${profile.uid}`;
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        blurb: clean,
        updatedAt: serverTimestamp(),
      });
      setBlurbDraft(clean);
      setStatusFeedback('Feed status updated.');
    } catch (error) {
      setErrorFeedback('Could not update your status. Please try again.');
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } finally {
      setSavingBlurb(false);
    }
  };

  const handleHomeFeedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveBlurbToFirestore(blurbDraft);
  };

  const handleUpdateBodyColors = async (nextColors: BodyColors): Promise<void> => {
    const normalized = resolveBodyColors(nextColors);
    setOptimisticColors(normalized);
    setSavingColors(true);
    setStatusFeedback(null);
    setErrorFeedback(null);

    const docPath = `users/${profile.uid}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', profile.uid), {
        bodyColors: normalized,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'publicProfiles', profile.uid),
        {
          uid: profile.uid,
          username: profile.username,
          usernameLower: profile.usernameLower,
          bodyColors: normalized,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await batch.commit();
      setStatusFeedback('Body colors saved to your Rubix16 profile.');
    } catch (error) {
      setOptimisticColors(null);
      setErrorFeedback('Could not save your body colors. Please try again.');
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } finally {
      setSavingColors(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#e3e3e3] text-[#191919]">
      {/* Playable Fullscreen In-Browser 2016 Baseplate / Studio Game Engine */}
      {activePlaySession && (
        <BaseplatePlayer
          username={profile.username}
          bodyColors={bodyColors}
          gameTitle={activePlaySession.title}
          creatorUsername={activePlaySession.creatorUsername}
          customBricks={activePlaySession.bricks}
          customBaseplate={activePlaySession.customBaseplate}
          onExit={() => setActivePlaySession(null)}
        />
      )}

      {/* Classic 2016 Rubix16 Blue Top Header (#0074bd) */}
      <header className="sticky top-0 z-40 w-full h-[42px] bg-[#0074bd] shadow-[0_1px_3px_rgba(0,0,0,0.22)] flex items-center justify-between px-2.5 sm:px-4 gap-3">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 768) {
                setMobileDrawerOpen((prev) => !prev);
              } else {
                setSidebarOpen((prev) => !prev);
              }
            }}
            aria-label="Toggle navigation sidebar"
            className="p-1 text-white/95 hover:bg-white/15 rounded-[2px] transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('home')}
            aria-label="Rubix16 Home"
            className="flex items-center gap-1.5 hover:opacity-95 transition-opacity cursor-pointer shrink-0"
          >
            <Rubix16Logo variant="icon" />
          </button>

          <nav
            aria-label="Primary sections"
            className="hidden sm:flex items-center gap-5 text-[15px] font-normal text-white"
          >
            {TOP_NAV_ITEMS.map((item) => {
              const isActive =
                activeSection === item.id ||
                (item.id === 'games' && activeSection === 'game_detail');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-white font-semibold'
                      : 'border-transparent text-white/90 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Classic 2016 White Search Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex items-center bg-white rounded-[2px] h-[28px] w-[220px] lg:w-[270px] overflow-hidden ml-1"
          >
            <label htmlFor="rubix16-top-search" className="sr-only">
              Search Rubix16
            </label>
            <input
              id="rubix16-top-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="w-full h-full px-2.5 text-[14px] text-[#393b3d] placeholder:text-[#a8a8a8] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Submit search"
              className="h-full px-2 text-[#393b3d] hover:bg-[#f2f2f2] transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Right Currency (Bricks & Tix) & Settings Gear */}
        <div className="flex items-center gap-3 text-white shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate(canAccessAdminPanel ? 'admin' : 'bricks')}
            className="flex items-center gap-1.5 text-[14px] font-semibold hover:bg-white/15 px-2 py-1 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap tabular-nums"
            title="Rubix16 Bricks Balance"
          >
            <BrickCurrencyIcon className="w-[18px] h-[18px] text-[#7dffb0] shrink-0" />
            <span>{profile.robux.toLocaleString()}</span>
            <span className="hidden lg:inline text-[12px] font-normal text-white/85">
              Bricks
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigate(canAccessAdminPanel ? 'admin' : 'bricks')}
            className="hidden sm:flex items-center gap-1.5 text-[13.5px] text-white/95 hover:bg-white/15 px-2 py-1 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap tabular-nums"
            title="Classic 2016 Tix Balance"
          >
            <TixCurrencyIcon className="w-[17px] h-[17px] text-[#ffd470] shrink-0" />
            <span>{profile.tix.toLocaleString()} Tix</span>
          </button>

          <div className="relative" ref={settingsMenuRef}>
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-label="Account settings"
              aria-expanded={settingsOpen}
              className="p-1 text-white/95 hover:bg-white/15 rounded-[2px] transition-colors cursor-pointer"
            >
              <Settings className="w-5 h-5" />
            </button>

            {settingsOpen && (
              <div className="absolute right-0 mt-1.5 w-44 bg-white text-[#393b3d] rounded-[2px] shadow-lg border border-[#d0d0d0] py-1 z-50 text-[14px]">
                <div className="px-3.5 py-2 border-b border-[#ececec] text-[13px] font-semibold text-[#191919] truncate">
                  {profile.username}
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigate('profile')}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#f2f4f5] transition-colors cursor-pointer"
                >
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('character')}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#f2f4f5] transition-colors cursor-pointer"
                >
                  Character
                </button>
                {canAccessAdminPanel && (
                  <button
                    type="button"
                    onClick={() => handleNavigate('admin')}
                    className="w-full text-left px-3.5 py-2 text-[#0074bd] font-semibold hover:bg-[#eef7fd] transition-colors cursor-pointer"
                  >
                    Admin Panel
                  </button>
                )}
                <div className="my-1 border-t border-[#ececec]" />
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full text-left px-3.5 py-2 text-[#c92a2a] hover:bg-[#fff5f5] transition-colors cursor-pointer"
                >
                  Log Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Body Layout: Classic 2016 Left White Sidebar + Gray Main Feed */}
      <div className="flex-1 flex relative">
        {mobileDrawerOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/40 md:hidden"
            onClick={() => setMobileDrawerOpen(false)}
          />
        )}

        <aside
          aria-label="Account navigation"
          className={`${
            mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          } ${
            sidebarOpen
              ? 'md:translate-x-0 md:w-[175px]'
              : 'md:-translate-x-full md:w-0 md:overflow-hidden md:border-r-0'
          } fixed md:sticky top-[42px] left-0 z-30 h-[calc(100vh-42px)] w-[190px] bg-white border-r border-[#d4d4d4] flex flex-col justify-between transition-transform duration-150 shrink-0`}
        >
          <div className="py-2.5 overflow-y-auto">
            <div className="px-4 py-2 mb-1 border-b border-[#ececec]">
              <button
                type="button"
                onClick={() => handleNavigate('profile')}
                className="flex items-center gap-1.5 text-[15px] font-semibold text-[#191919] hover:text-[#0074bd] w-full text-left cursor-pointer"
              >
                <span className="truncate">{profile.username}</span>
                {isAdminPlayer && <AdminBadge variant="compact" />}
              </button>
            </div>

            <nav className="flex flex-col">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                const showFriendBadge = item.id === 'friends' && incomingRequests.length > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex items-center justify-between gap-2 px-4 py-2 text-[15px] text-left transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'text-[#0074bd] font-semibold bg-[#f2f7fb]'
                        : 'text-[#393b3d] hover:bg-[#f5f5f5]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-[18px] h-[18px] shrink-0 stroke-[1.75]" />
                      <span>{item.label}</span>
                    </span>
                    {showFriendBadge && (
                      <span className="px-1.5 py-0.5 bg-[#00a2ff] text-white text-[11px] font-bold rounded-[10px] leading-none tabular-nums">
                        {incomingRequests.length}
                      </span>
                    )}
                  </button>
                );
              })}

              {canAccessAdminPanel && (
                <>
                  <div className="my-1.5 mx-3 border-t border-[#ececec]" />
                  <button
                    type="button"
                    onClick={() => handleNavigate('admin')}
                    className={`flex items-center gap-3 px-4 py-2 text-[15px] text-left transition-colors cursor-pointer whitespace-nowrap ${
                      activeSection === 'admin'
                        ? 'text-[#0074bd] font-semibold bg-[#eef7fd]'
                        : 'text-[#0074bd] font-medium hover:bg-[#f2f7fb]'
                    }`}
                  >
                    <Shield className="w-[18px] h-[18px] shrink-0 stroke-[1.9]" />
                    <span>Admin Panel</span>
                  </button>
                </>
              )}
            </nav>

            <div className="px-3 pt-4 pb-3">
              <button
                type="button"
                onClick={() => setUpgradeModalOpen(true)}
                className="w-full py-1.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[14px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
              >
                Upgrade Now
              </button>
            </div>
          </div>
        </aside>

        {/* Main Center 2016 Content Area */}
        <main className="flex-1 min-w-0 px-4 sm:px-7 py-6 sm:py-7">
          <div className="max-w-[970px] mx-auto space-y-7">
            {activeSection === 'home' && (
              <>
                {/* 2016 Hero User Greeting Row */}
                <section className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <button
                    type="button"
                    onClick={() => handleNavigate('profile')}
                    title="View your Profile"
                    className="group relative rounded-full cursor-pointer self-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0074bd]"
                  >
                    <R6AvatarImage
                      bodyColors={bodyColors}
                      mode="headshot"
                      sizePx={300}
                      sizeClass="w-[116px] h-[116px] sm:w-[126px] sm:h-[126px]"
                      className="group-hover:border-[#00a2ff] transition-colors"
                    />
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-[30px] sm:text-[34px] font-normal text-[#191919] leading-tight">
                        Hello, {profile.username}!
                      </h1>
                      {isAdminPlayer && <AdminBadge variant="inline" />}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[14px] text-[#606266]">
                      <span>Joined {joinDateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => handleNavigate('character')}
                        className="text-[#00a2ff] hover:underline cursor-pointer"
                      >
                        Customize Body Colors
                      </button>
                    </div>
                  </div>
                </section>

                {/* Friends (Live Firestore Strip) */}
                <section aria-labelledby="home-friends-heading">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2.5">
                      <h2
                        id="home-friends-heading"
                        className="text-[20px] font-light text-[#191919]"
                      >
                        Friends ({friendsList.length})
                      </h2>
                      {incomingRequests.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('friends')}
                          className="px-2 py-0.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[12px] font-semibold rounded-[2px] cursor-pointer"
                        >
                          {incomingRequests.length} Request{incomingRequests.length === 1 ? '' : 's'}
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigate('friends')}
                      className="px-4 py-1 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      See All
                    </button>
                  </div>

                  {friendsList.length > 0 ? (
                    <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-4 py-4 flex items-center gap-4 overflow-x-auto">
                      {friendsList.slice(0, 9).map((friend) => {
                        const presenceMeta = getPresenceVisualMeta(friend.presence);
                        return (
                          <button
                            key={friend.friendshipId}
                            type="button"
                            onClick={() => handleNavigate('friends')}
                            className="w-[92px] shrink-0 flex flex-col items-center text-center group cursor-pointer"
                          >
                            <div className="relative">
                              <R6AvatarImage
                                bodyColors={friend.bodyColors}
                                mode="headshot"
                                sizePx={160}
                                sizeClass="w-[74px] h-[74px]"
                                alt={friend.username}
                                className="group-hover:border-[#00a2ff] transition-colors"
                              />
                              <span
                                title={presenceMeta.label}
                                aria-label={`${friend.username} is ${presenceMeta.label}`}
                                className={`absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full border-2 border-white ${presenceMeta.dotColorClass}`}
                              />
                            </div>
                            <div className="mt-1.5 flex items-center justify-center gap-1 max-w-full">
                              <span className="text-[12.5px] text-[#393b3d] group-hover:text-[#0074bd] truncate">
                                {friend.username}
                              </span>
                              {isRubix16Admin(friend.username) && <AdminBadge variant="compact" />}
                            </div>
                            <span
                              className={`text-[11px] font-medium truncate max-w-full ${presenceMeta.textColorClass}`}
                            >
                              {presenceMeta.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-7 text-center">
                      <p className="text-[15px] text-[#606266]">
                        You do not have any Rubix16 friends yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleNavigate('friends')}
                        className="mt-3 px-4 py-1.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13.5px] font-semibold rounded-[3px] cursor-pointer"
                      >
                        Find &amp; Add Friends
                      </button>
                    </div>
                  )}
                </section>

                {/* Published Community Games Showcase (shows Main Page 1:1 Icons) */}
                <section aria-labelledby="home-games-heading">
                  <div className="flex items-center justify-between mb-2.5">
                    <h2
                      id="home-games-heading"
                      className="text-[20px] font-light text-[#191919]"
                    >
                      Games
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleNavigate('develop')}
                        className="px-3.5 py-1 bg-[#02b757] hover:bg-[#00a250] text-white text-[13px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Create Game
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigate('games')}
                        className="px-4 py-1 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        See All
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4">
                    {publishedGames.slice(0, 5).map((game) => (
                      <PublishedGameCard
                        key={game.id}
                        game={game}
                        onOpenDetail={() => handleOpenPublishedGameDetail(game)}
                      />
                    ))}
                    <BaseplateGameCard
                      gameState={gameState}
                      onOpenDetail={handleOpenBaseplateDetail}
                    />
                  </div>
                </section>

                {/* Recently Played */}
                <section aria-labelledby="home-recent-heading">
                  <div className="flex items-center justify-between mb-2.5">
                    <h2
                      id="home-recent-heading"
                      className="text-[20px] font-light text-[#191919]"
                    >
                      Recently Played
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleNavigate('games')}
                      className="px-4 py-1 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      See All
                    </button>
                  </div>

                  {gameState.hasPlayed ? (
                    <div className="flex flex-wrap gap-4">
                      <BaseplateGameCard
                        gameState={gameState}
                        onOpenDetail={handleOpenBaseplateDetail}
                      />
                    </div>
                  ) : (
                    <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-8 text-center">
                      <p className="text-[15px] text-[#606266]">
                        No recently played games yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleNavigate('games')}
                        className="mt-3 px-4 py-1.5 bg-[#02b757] hover:bg-[#00a250] text-white text-[13.5px] font-semibold rounded-[3px] cursor-pointer"
                      >
                        Browse Games
                      </button>
                    </div>
                  )}
                </section>

                {/* My Favorites */}
                <section aria-labelledby="home-favorites-heading">
                  <div className="flex items-center justify-between mb-2.5">
                    <h2
                      id="home-favorites-heading"
                      className="text-[20px] font-light text-[#191919]"
                    >
                      My Favorites
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleNavigate('games')}
                      className="px-4 py-1 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      See All
                    </button>
                  </div>

                  {gameState.favorited ? (
                    <div className="flex flex-wrap gap-4">
                      <BaseplateGameCard
                        gameState={gameState}
                        onOpenDetail={handleOpenBaseplateDetail}
                      />
                    </div>
                  ) : (
                    <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-7 text-center">
                      <p className="text-[15px] text-[#606266]">
                        You have not favorited any games yet.
                      </p>
                    </div>
                  )}
                </section>

                {/* My Feed */}
                <section aria-labelledby="home-feed-heading">
                  <h2
                    id="home-feed-heading"
                    className="text-[20px] font-light text-[#191919] mb-2.5"
                  >
                    My Feed
                  </h2>

                  <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5 space-y-4">
                    <form
                      onSubmit={handleHomeFeedSubmit}
                      className="flex flex-col sm:flex-row gap-2.5"
                    >
                      <label htmlFor="home-status-input" className="sr-only">
                        What are you up to?
                      </label>
                      <input
                        id="home-status-input"
                        type="text"
                        maxLength={BLURB_MAX_LENGTH}
                        value={blurbDraft}
                        onChange={(e) => setBlurbDraft(e.target.value)}
                        placeholder="What are you up to?"
                        className="flex-1 h-[38px] px-3 text-[15px] text-[#393b3d] bg-white border border-[#b8b8b8] rounded-[2px] placeholder:text-[#a8a8a8] focus:border-[#00a2ff] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingBlurb}
                        className="h-[38px] px-5 bg-[#02b757] hover:bg-[#00a250] disabled:opacity-65 text-white text-[14px] font-semibold rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {savingBlurb ? 'Sharing...' : 'Share'}
                      </button>
                    </form>

                    {statusFeedback && (
                      <p className="text-[13px] text-[#028a42]">{statusFeedback}</p>
                    )}
                    {errorFeedback && (
                      <p role="alert" className="text-[13px] text-[#d82828]">
                        {errorFeedback}
                      </p>
                    )}

                    <div className="pt-3 border-t border-[#ececec] flex items-start gap-3.5">
                      <R6AvatarImage
                        bodyColors={bodyColors}
                        mode="headshot"
                        sizePx={160}
                        sizeClass="w-[48px] h-[48px]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#0074bd]">
                          <span>{profile.username}</span>
                          {isAdminPlayer && <AdminBadge variant="inline" />}
                        </div>
                        <p className="mt-0.5 text-[14.5px] text-[#393b3d] break-words">
                          {profile.blurb ? (
                            <>“{profile.blurb}”</>
                          ) : (
                            <span className="text-[#8c8c8c]">
                              No status posted yet. Share what you are building on Rubix16!
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>
              </>
            )}

            {(activeSection === 'games' || activeSection === 'game_detail') && (
              <GamesSection
                mode={activeSection === 'game_detail' ? 'detail' : 'directory'}
                searchQuery={submittedSearch}
                gameState={gameState}
                publishedGames={publishedGames}
                selectedGame={selectedPublishedGame}
                currentUserUid={profile.uid}
                isAdmin={canAccessAdminPanel}
                onClearSearch={() => {
                  setSearchQuery('');
                  setSubmittedSearch('');
                }}
                onOpenDetail={handleOpenBaseplateDetail}
                onSelectPublishedGame={handleOpenPublishedGameDetail}
                onBackToDirectory={() => {
                  setSelectedPublishedGameId(null);
                  handleNavigate('games');
                }}
                onPlayBaseplate={handlePlayBaseplate}
                onPlayPublishedGame={handlePlayPublishedGame}
                onEditPublishedGame={handleEditPublishedGame}
                onDeletePublishedGame={handleDeletePublishedGame}
                onOpenStudio={() => handleNavigate('develop')}
                onToggleFavorite={handleToggleBaseplateFavorite}
                onToggleFollow={() =>
                  setLocalBaseplatePrefs((prev) => ({
                    ...prev,
                    following: !prev.following,
                  }))
                }
                onSetVote={handleSetBaseplateVote}
              />
            )}

            {activeSection === 'develop' && (
              <StudioEditor
                profile={profile}
                myPublishedGames={myPublishedGames}
                initialGame={editingStudioGame}
                onPlayTest={handlePlayTestStudio}
                onPublished={(published) => {
                  setEditingStudioGame(published);
                  setSelectedPublishedGameId(published.id);
                  handleNavigate('game_detail');
                }}
                onBackToGames={() => handleNavigate('games')}
              />
            )}

            {activeSection === 'character' && (
              <CharacterEditor
                username={profile.username}
                bodyColors={bodyColors}
                isSaving={savingColors}
                statusMessage={statusFeedback}
                errorMessage={errorFeedback}
                onUpdateBodyColors={handleUpdateBodyColors}
                onBackToProfile={() => handleNavigate('profile')}
              />
            )}

            {activeSection === 'friends' && (
              <FriendsSection
                profile={profile}
                friends={friendsList}
                incomingRequests={incomingRequests}
                outgoingRequests={outgoingRequests}
                publicProfilesMap={publicProfilesMap}
                presenceNowMs={presenceNowMs}
              />
            )}

            {activeSection === 'profile' && (
              <ProfileView
                profile={profile}
                bodyColors={bodyColors}
                joinDateLabel={joinDateLabel}
                friendsCount={friendsList.length}
                presenceStatus={myPresenceStatus}
                myPublishedGames={myPublishedGames}
                onSaveBlurb={saveBlurbToFirestore}
                onNavigateCharacter={() => handleNavigate('character')}
                onNavigateFriends={() => handleNavigate('friends')}
                onOpenPublishedGame={handleOpenPublishedGameDetail}
                onOpenStudio={() => handleNavigate('develop')}
              />
            )}

            {activeSection === 'admin' && canAccessAdminPanel && (
              <AdminPanel profile={profile} />
            )}

            {activeSection !== 'home' &&
              activeSection !== 'games' &&
              activeSection !== 'game_detail' &&
              activeSection !== 'develop' &&
              activeSection !== 'friends' &&
              activeSection !== 'character' &&
              activeSection !== 'profile' &&
              !(activeSection === 'admin' && canAccessAdminPanel) && (
                <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-8 text-center">
                  <h1 className="text-[24px] font-light text-[#191919] capitalize mb-2">
                    Rubix16 {activeSection === 'bricks' ? 'Bricks & Tix' : activeSection}
                  </h1>
                  <p className="text-[15px] text-[#606266] max-w-md mx-auto mb-5">
                    This 2016 Rubix16 page is ready to be built next. Your account{' '}
                    <strong>{profile.username}</strong> currently has{' '}
                    <strong>{profile.robux.toLocaleString()} Bricks</strong> and{' '}
                    <strong>{profile.tix.toLocaleString()} Tix</strong>.
                  </p>
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    {canAccessAdminPanel && activeSection === 'bricks' && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('admin')}
                        className="px-5 py-2 bg-[#02b757] hover:bg-[#00a250] text-white text-[14px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Open Admin Panel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleNavigate('home')}
                      className="px-5 py-2 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[14px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Back to Home
                    </button>
                  </div>
                </section>
              )}
          </div>
        </main>
      </div>

      {/* Upgrade Now Info Modal */}
      {upgradeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upgrade-modal-title"
          onClick={() => setUpgradeModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-[3px] shadow-xl border border-[#d4d4d4] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0074bd] text-white">
              <h2 id="upgrade-modal-title" className="text-[17px] font-semibold">
                Rubix16 Builders Club
              </h2>
              <button
                type="button"
                onClick={() => setUpgradeModalOpen(false)}
                aria-label="Close modal"
                className="p-1 text-white/85 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 text-[14.5px] text-[#4f5256] space-y-3">
              <p>
                Every Rubix16 revival account starts free with{' '}
                <strong>15 Bricks</strong> and <strong>10 classic Tix</strong>.
              </p>
              <p>
                Ask anytime if you want to build the classic 2016 Builders Club membership tiers or Catalog store next.
              </p>
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setUpgradeModalOpen(false)}
                  className="px-4 py-1.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[14px] font-semibold rounded-[3px] cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
