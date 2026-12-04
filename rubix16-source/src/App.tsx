import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { STARTER_ROBUX, STARTER_TIX } from './lib/validation';
import { CLASSIC_NOOB_COLORS } from './lib/avatars';
import type { MonthOption, SignupFormData, UserProfile } from './types/account';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignupPage } from './components/SignupPage';
import { HomeDashboard } from './components/HomeDashboard';

function Rubix16App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Track Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setProfileLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to the signed-in user's private Rubix16 profile
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    setProfileLoading(true);
    const userDocPath = `users/${firebaseUser.uid}`;
    const userRef = doc(db, 'users', firebaseUser.uid);

    const unsubscribe = onSnapshot(
      userRef,
      (snapshot) => {
        if (snapshot.exists()) {
          setProfile(snapshot.data() as UserProfile);
        } else {
          setProfile(null);
        }
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, userDocPath);
      }
    );

    return () => unsubscribe();
  }, [authReady, firebaseUser]);

  const handleSignupSubmit = async (formData: SignupFormData): Promise<void> => {
    setIsSubmitting(true);
    setAuthError(null);

    try {
      let activeUser = auth.currentUser;
      if (!activeUser) {
        const credential = await signInWithPopup(auth, googleProvider);
        activeUser = credential.user;
      }

      if (!activeUser) {
        setAuthError('Sign-in was cancelled. Please try again.');
        return;
      }

      // Check if this Google account already has a Rubix16 profile
      const existingProfilePath = `users/${activeUser.uid}`;
      let existingProfileSnap;
      try {
        existingProfileSnap = await getDoc(doc(db, 'users', activeUser.uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, existingProfilePath);
      }

      if (existingProfileSnap.exists()) {
        // Existing Rubix16 account found — onSnapshot will automatically transition to Home
        setProfile(existingProfileSnap.data() as UserProfile);
        return;
      }

      // Verify username is still available before atomic batch commit
      const usernameClean = formData.username.trim();
      const usernameLower = usernameClean.toLowerCase();
      const usernameDocPath = `usernames/${usernameLower}`;
      let usernameSnap;
      try {
        usernameSnap = await getDoc(doc(db, 'usernames', usernameLower));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, usernameDocPath);
      }

      if (usernameSnap.exists()) {
        setAuthError('That username was just taken. Please pick another username.');
        return;
      }

      // Atomic creation of private user profile + public avatar card + username uniqueness lock
      const batch = writeBatch(db);
      const userRef = doc(db, 'users', activeUser.uid);
      const publicProfileRef = doc(db, 'publicProfiles', activeUser.uid);
      const usernameRef = doc(db, 'usernames', usernameLower);

      batch.set(userRef, {
        uid: activeUser.uid,
        username: usernameClean,
        usernameLower,
        birthdayMonth: formData.month as MonthOption,
        birthdayDay: Number(formData.day),
        birthdayYear: Number(formData.year),
        gender: formData.gender,
        robux: STARTER_ROBUX,
        tix: STARTER_TIX,
        blurb: '',
        bodyColors: CLASSIC_NOOB_COLORS,
        joinDate: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(publicProfileRef, {
        uid: activeUser.uid,
        username: usernameClean,
        usernameLower,
        bodyColors: CLASSIC_NOOB_COLORS,
        isOnline: true,
        inGame: false,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(usernameRef, {
        username: usernameClean,
        uid: activeUser.uid,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, existingProfilePath);
      }
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Google sign-in window was closed before finishing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Please allow popups for this site so Google Sign-In can complete.');
      } else {
        setAuthError('Unable to finish account signup. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginWithGoogle = async (): Promise<void> => {
    setIsSubmitting(true);
    setAuthError(null);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const user = credential.user;
      const userDocPath = `users/${user.uid}`;
      let snap;
      try {
        snap = await getDoc(doc(db, 'users', user.uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, userDocPath);
      }

      if (!snap.exists()) {
        setAuthError(
          'No Rubix16 profile is linked to this Google account yet. Complete the signup form to create yours.'
        );
      }
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in popup was closed.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked by your browser. Please allow popups and try again.');
      } else {
        setAuthError('Could not log in right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async (): Promise<void> => {
    setAuthError(null);
    if (firebaseUser && profile) {
      try {
        await updateDoc(doc(db, 'publicProfiles', firebaseUser.uid), {
          isOnline: false,
          inGame: false,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Proceed with sign-out even if offline status write fails
      }
    }
    await signOut(auth);
  };

  if (!authReady || (firebaseUser && profileLoading && !profile)) {
    return (
      <div className="min-h-screen bg-[#f2f4f5] flex items-center justify-center">
        <div className="text-[16px] text-[#606266]">Loading Rubix16...</div>
      </div>
    );
  }

  if (firebaseUser && profile) {
    return (
      <HomeDashboard
        profile={profile}
        userEmail={firebaseUser.email}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <SignupPage
      pendingFirebaseUser={firebaseUser}
      isSubmitting={isSubmitting}
      authError={authError}
      onClearAuthError={() => setAuthError(null)}
      onSignupSubmit={handleSignupSubmit}
      onLoginWithGoogle={handleLoginWithGoogle}
      onSwitchGoogleAccount={handleLogout}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Rubix16App />
    </ErrorBoundary>
  );
}
