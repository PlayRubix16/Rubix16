import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  getMaxDaysInMonth,
  MONTHS,
  USERNAME_MAX_LENGTH,
  validateBirthday,
  validatePasswordFormat,
  validateUsernameFormat,
  YEARS,
} from '../lib/validation';
import type { GenderOption, MonthOption, SignupFormData } from '../types/account';
import { Rubix16Logo } from './Rubix16Logo';
import { FemaleGenderIcon, MaleGenderIcon } from './GenderIcons';
import { LegalModal, type LegalModalType } from './LegalModal';
import { LoginModal } from './LoginModal';

const BACKDROP_URL = '/src/assets/images/rubix16_coaster_backdrop_1795019952867.jpg';

interface SignupPageProps {
  pendingFirebaseUser: User | null;
  isSubmitting: boolean;
  authError: string | null;
  onClearAuthError: () => void;
  onSignupSubmit: (formData: SignupFormData) => Promise<void>;
  onLoginWithGoogle: () => Promise<void>;
  onSwitchGoogleAccount: () => Promise<void>;
}

type UsernameAvailability = 'idle' | 'checking' | 'available' | 'taken';

export const SignupPage: React.FC<SignupPageProps> = ({
  pendingFirebaseUser,
  isSubmitting,
  authError,
  onClearAuthError,
  onSignupSubmit,
  onLoginWithGoogle,
  onSwitchGoogleAccount,
}) => {
  const [month, setMonth] = useState<MonthOption | ''>('');
  const [day, setDay] = useState<string>('');
  const [year, setYear] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [gender, setGender] = useState<GenderOption>('unspecified');

  const [touched, setTouched] = useState({
    birthday: false,
    username: false,
    password: false,
  });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [usernameAvailability, setUsernameAvailability] =
    useState<UsernameAvailability>('idle');
  const [backdropLoaded, setBackdropLoaded] = useState(true);

  const [activeLegalModal, setActiveLegalModal] = useState<LegalModalType>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  const maxDays = useMemo(() => getMaxDaysInMonth(month, year), [month, year]);
  const dayOptions = useMemo(
    () => Array.from({ length: maxDays }, (_, idx) => idx + 1),
    [maxDays]
  );

  // Clamp day if month/year changes to fewer days
  useEffect(() => {
    if (day && Number(day) > maxDays) {
      setDay('');
    }
  }, [day, maxDays]);

  const birthdayError = useMemo(
    () => validateBirthday(month, day, year),
    [month, day, year]
  );
  const usernameFormatError = useMemo(
    () => validateUsernameFormat(username),
    [username]
  );
  const passwordError = useMemo(
    () => validatePasswordFormat(password, username),
    [password, username]
  );

  // Live debounced Firestore username availability lookup
  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed || usernameFormatError) {
      setUsernameAvailability('idle');
      return;
    }

    let cancelled = false;
    setUsernameAvailability('checking');

    const timer = window.setTimeout(async () => {
      const lower = trimmed.toLowerCase();
      const docPath = `usernames/${lower}`;
      try {
        const snap = await getDoc(doc(db, 'usernames', lower));
        if (!cancelled) {
          setUsernameAvailability(snap.exists() ? 'taken' : 'available');
        }
      } catch (error) {
        if (!cancelled) {
          setUsernameAvailability('idle');
        }
        try {
          handleFirestoreError(error, OperationType.GET, docPath);
        } catch {
          // Handled silently during typing so form remains usable; re-verified on submit
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, usernameFormatError]);

  const handleGenderToggle = (selected: 'female' | 'male') => {
    setGender((current) => (current === selected ? 'unspecified' : selected));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setTouched({ birthday: true, username: true, password: true });
    onClearAuthError();

    if (birthdayError || usernameFormatError || passwordError) {
      return;
    }
    if (usernameAvailability === 'taken') {
      return;
    }

    await onSignupSubmit({
      month,
      day,
      year,
      username: username.trim(),
      password,
      gender,
    });
  };

  const showBirthdayError = (touched.birthday || submitAttempted) && birthdayError;
  const showUsernameError =
    (touched.username || submitAttempted) &&
    (usernameFormatError || (usernameAvailability === 'taken' ? 'That username is already in use.' : null));
  const showPasswordError = (touched.password || submitAttempted) && passwordError;

  return (
    <div className="min-h-screen flex flex-col bg-[#f2f4f5]">
      {/* Full-viewport 2016 Hero Signup Section */}
      <section className="relative min-h-screen w-full flex flex-col overflow-hidden bg-gradient-to-b from-[#49c6ff] via-[#7de0ff] to-[#4fa832]">
        {/* Generated 2016 Roller Coaster Theme Park Backdrop */}
        {backdropLoaded && (
          <img
            src={BACKDROP_URL}
            alt="Rubix16 classic red roller coaster looping across blocky green theme park hills"
            referrerPolicy="no-referrer"
            onError={() => setBackdropLoaded(false)}
            className="absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
          />
        )}

        {/* Subtle atmospheric contrast vignette so foreground elements stay crisp */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-black/15 via-transparent to-black/15 pointer-events-none"
        />

        {/* Top-Right Classic 2016 Log In Action */}
        <header className="relative z-20 w-full flex items-center justify-end px-5 sm:px-7 pt-4 sm:pt-5">
          <button
            type="button"
            onClick={() => {
              onClearAuthError();
              setIsLoginModalOpen(true);
            }}
            className="px-4 py-1.5 min-h-[36px] bg-[#02b757] hover:bg-[#00a250] active:bg-[#008e45] text-white text-[15px] font-semibold rounded-[3px] shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Log In
          </button>
        </header>

        {/* Main 2-Column 2016 Hero Stage */}
        <main className="relative z-10 flex-1 w-full max-w-[1220px] mx-auto px-5 sm:px-8 lg:px-12 py-8 lg:py-12 flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-10 lg:gap-14">
          {/* Left Brand Column: Tilted Red-Outlined RUBIX16 + Translucent Powering Imagination Bar */}
          <div className="w-full lg:w-1/2 flex flex-col items-center lg:items-center text-center">
            <div className="w-full max-w-[440px] flex flex-col items-center">
              <Rubix16Logo variant="hero" className="w-[310px] sm:w-[410px] lg:w-[445px]" />

              <div className="mt-1.5 bg-black/65 px-6 sm:px-8 py-2 sm:py-2.5 inline-flex items-center justify-center">
                <p className="text-white text-[24px] sm:text-[31px] lg:text-[34px] font-light tracking-[0.015em] leading-none whitespace-nowrap">
                  Powering Imagination
                  <sup className="text-[13px] sm:text-[15px] font-normal ml-0.5 -top-3">
                    ™
                  </sup>
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Iconic 2016 Crisp White Signup Box */}
          <div className="w-full lg:w-1/2 flex justify-center lg:justify-end">
            <div className="w-full max-w-[445px] bg-white rounded-[2px] shadow-[0_3px_18px_rgba(0,0,0,0.22)] px-6 sm:px-7 py-7">
              <h1 className="text-[21px] sm:text-[23px] font-light tracking-[0.02em] text-[#393b3d] text-center mb-6">
                SIGN UP AND START HAVING FUN!
              </h1>

              {pendingFirebaseUser && (
                <div className="mb-4 px-3.5 py-2.5 bg-[#f0f9ff] border border-[#b6e0fe] rounded-[3px] text-[13px] text-[#1e4e6e] flex items-center justify-between gap-2">
                  <span className="truncate">
                    Signed in as <strong>{pendingFirebaseUser.email}</strong>. Pick your Rubix16 profile below.
                  </span>
                  <button
                    type="button"
                    onClick={onSwitchGoogleAccount}
                    className="text-[#0074bd] hover:underline font-semibold shrink-0 cursor-pointer"
                  >
                    Switch
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {/* 1. Unified 2016 Birthday Selector Row */}
                <div>
                  <div
                    className={`h-[42px] w-full flex items-stretch bg-white border rounded-[3px] overflow-hidden transition-colors ${
                      showBirthdayError
                        ? 'border-[#d82828]'
                        : 'border-[#b8b8b8] focus-within:border-[#00a2ff]'
                    }`}
                  >
                    <div className="w-[24%] min-w-[78px] px-2.5 flex items-center text-[15px] text-[#555555] border-r border-[#c8c8c8] select-none shrink-0">
                      Birthday
                    </div>

                    {/* Month */}
                    <div className="relative flex-1 min-w-0 border-r border-[#c8c8c8]">
                      <label htmlFor="signup-month" className="sr-only">
                        Birth Month
                      </label>
                      <select
                        id="signup-month"
                        value={month}
                        onChange={(e) => {
                          setMonth(e.target.value as MonthOption | '');
                          setTouched((prev) => ({ ...prev, birthday: true }));
                        }}
                        className={`w-full h-full pl-2.5 pr-7 text-[15px] bg-transparent appearance-none focus:outline-none cursor-pointer ${
                          month ? 'text-[#393b3d]' : 'text-[#757575]'
                        }`}
                      >
                        <option value="">Month</option>
                        {MONTHS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        className="w-4 h-4 text-[#4a4a4a] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                    </div>

                    {/* Day */}
                    <div className="relative w-[22%] min-w-[66px] border-r border-[#c8c8c8]">
                      <label htmlFor="signup-day" className="sr-only">
                        Birth Day
                      </label>
                      <select
                        id="signup-day"
                        value={day}
                        onChange={(e) => {
                          setDay(e.target.value);
                          setTouched((prev) => ({ ...prev, birthday: true }));
                        }}
                        className={`w-full h-full pl-2.5 pr-6 text-[15px] bg-transparent appearance-none focus:outline-none cursor-pointer tabular-nums ${
                          day ? 'text-[#393b3d]' : 'text-[#757575]'
                        }`}
                      >
                        <option value="">Day</option>
                        {dayOptions.map((d) => (
                          <option key={d} value={String(d)}>
                            {d}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        className="w-4 h-4 text-[#4a4a4a] absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                    </div>

                    {/* Year */}
                    <div className="relative w-[26%] min-w-[78px]">
                      <label htmlFor="signup-year" className="sr-only">
                        Birth Year
                      </label>
                      <select
                        id="signup-year"
                        value={year}
                        onChange={(e) => {
                          setYear(e.target.value);
                          setTouched((prev) => ({ ...prev, birthday: true }));
                        }}
                        className={`w-full h-full pl-2.5 pr-6 text-[15px] bg-transparent appearance-none focus:outline-none cursor-pointer tabular-nums ${
                          year ? 'text-[#393b3d]' : 'text-[#757575]'
                        }`}
                      >
                        <option value="">Year</option>
                        {YEARS.map((y) => (
                          <option key={y} value={String(y)}>
                            {y}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        className="w-4 h-4 text-[#4a4a4a] absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                    </div>
                  </div>
                  {showBirthdayError && (
                    <p role="alert" className="mt-1 text-[12.5px] text-[#d82828]">
                      {birthdayError}
                    </p>
                  )}
                </div>

                {/* 2. Username Input */}
                <div>
                  <label htmlFor="signup-username" className="sr-only">
                    Username
                  </label>
                  <input
                    id="signup-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    maxLength={USERNAME_MAX_LENGTH}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (authError) onClearAuthError();
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, username: true }))}
                    placeholder="Don't use your real name"
                    className={`w-full h-[42px] px-3 text-[15px] text-[#393b3d] bg-white border rounded-[3px] placeholder:text-[#b8b8b8] focus:outline-none transition-colors ${
                      showUsernameError
                        ? 'border-[#d82828]'
                        : 'border-[#b8b8b8] focus:border-[#00a2ff]'
                    }`}
                  />
                  {showUsernameError ? (
                    <p role="alert" className="mt-1 text-[12.5px] text-[#d82828]">
                      {showUsernameError}
                    </p>
                  ) : username.trim() && !usernameFormatError ? (
                    <p className="mt-1 text-[12.5px]">
                      {usernameAvailability === 'checking' && (
                        <span className="text-[#757575]">Checking username availability...</span>
                      )}
                      {usernameAvailability === 'available' && (
                        <span className="text-[#028a42]">Username is available.</span>
                      )}
                      {usernameAvailability === 'taken' && (
                        <span className="text-[#d82828]">That username is already in use.</span>
                      )}
                    </p>
                  ) : null}
                </div>

                {/* 3. Password Input */}
                <div>
                  <label htmlFor="signup-password" className="sr-only">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                      placeholder="At least 8 characters"
                      className={`w-full h-[42px] pl-3 pr-10 text-[15px] text-[#393b3d] bg-white border rounded-[3px] placeholder:text-[#b8b8b8] focus:outline-none transition-colors ${
                        showPasswordError
                          ? 'border-[#d82828]'
                          : 'border-[#b8b8b8] focus:border-[#00a2ff]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8c8c8c] hover:text-[#393b3d] transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {showPasswordError && (
                    <p role="alert" className="mt-1 text-[12.5px] text-[#d82828]">
                      {passwordError}
                    </p>
                  )}
                </div>

                {/* 4. Classic 2016 Gender Bar */}
                <div className="h-[44px] w-full px-3 bg-white border border-[#b8b8b8] rounded-[3px] flex items-center">
                  <span className="text-[15px] text-[#555555] select-none w-[28%]">
                    Gender
                  </span>

                  <div className="flex-1 flex items-center justify-around pr-6">
                    <button
                      type="button"
                      onClick={() => handleGenderToggle('female')}
                      aria-label="Female"
                      aria-pressed={gender === 'female'}
                      className="p-1 rounded-full hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#00a2ff] transition-transform cursor-pointer"
                    >
                      <FemaleGenderIcon selected={gender === 'female'} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleGenderToggle('male')}
                      aria-label="Male"
                      aria-pressed={gender === 'male'}
                      className="p-1 rounded-full hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#00a2ff] transition-transform cursor-pointer"
                    >
                      <MaleGenderIcon selected={gender === 'male'} />
                    </button>
                  </div>
                </div>

                {/* 5. Authentic 2016 Legal Notice */}
                <p className="text-[13px] leading-[1.45] text-[#555555] pt-0.5">
                  By clicking Sign Up, you are agreeing to the{' '}
                  <button
                    type="button"
                    onClick={() => setActiveLegalModal('terms')}
                    className="text-[#00a2ff] hover:underline cursor-pointer"
                  >
                    Terms of Use
                  </button>{' '}
                  including the arbitration clause and you are acknowledging the{' '}
                  <button
                    type="button"
                    onClick={() => setActiveLegalModal('privacy')}
                    className="text-[#00a2ff] hover:underline cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="text-[13px] text-[#d82828] bg-[#fff2f2] border border-[#f5c2c2] rounded-[3px] px-3 py-2"
                  >
                    {authError}
                  </div>
                )}

                {/* 6. Full-Width Green 2016 Sign Up CTA */}
                <button
                  type="submit"
                  disabled={isSubmitting || usernameAvailability === 'checking'}
                  className="w-full h-[42px] bg-[#02b757] hover:bg-[#00a250] active:bg-[#008e45] disabled:opacity-65 text-white text-[16px] font-semibold rounded-[3px] transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#02b757]"
                >
                  {isSubmitting ? 'Creating Account...' : 'Sign Up'}
                </button>
              </form>
            </div>
          </div>
        </main>
      </section>

      {/* Quiet Classic 2016 Footer Below the Fold */}
      <footer className="bg-white border-t border-[#e3e3e3] py-6 px-6">
        <div className="max-w-[1100px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-[13.5px] text-[#757575]">
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center justify-center gap-6"
          >
            <button
              type="button"
              onClick={() => setActiveLegalModal('about')}
              className="hover:text-[#393b3d] transition-colors cursor-pointer whitespace-nowrap"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalModal('help')}
              className="hover:text-[#393b3d] transition-colors cursor-pointer whitespace-nowrap"
            >
              Help
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalModal('terms')}
              className="hover:text-[#393b3d] transition-colors cursor-pointer whitespace-nowrap"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalModal('privacy')}
              className="hover:text-[#393b3d] transition-colors cursor-pointer whitespace-nowrap"
            >
              Privacy
            </button>
          </nav>

          <p className="text-[12.5px] text-[#8c8c8c] text-center sm:text-right">
            © 2016–2026 Rubix16. Independent 2016-era revival project.
          </p>
        </div>
      </footer>

      <LegalModal
        activeModal={activeLegalModal}
        onClose={() => setActiveLegalModal(null)}
      />

      <LoginModal
        isOpen={isLoginModalOpen}
        isSubmitting={isSubmitting}
        errorMessage={authError}
        onClose={() => {
          onClearAuthError();
          setIsLoginModalOpen(false);
        }}
        onLoginWithGoogle={async () => {
          await onLoginWithGoogle();
          setIsLoginModalOpen(false);
        }}
      />
    </div>
  );
};
