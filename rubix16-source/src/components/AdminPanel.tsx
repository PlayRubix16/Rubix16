import React, { useState } from 'react';
import { Check, RotateCcw, Shield, Sparkles, X } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { isRubix16Admin } from '../lib/badges';
import { STARTER_ROBUX, STARTER_TIX } from '../lib/validation';
import type { UserProfile } from '../types/account';
import { AdminBadge } from './AdminBadge';

interface AdminPanelProps {
  profile: UserProfile;
}

const MAX_CURRENCY_BALANCE = 1_000_000_000;
const PRESET_AMOUNTS = [100, 1000, 10000, 100000];

export const BrickCurrencyIcon: React.FC<{ className?: string }> = ({
  className = 'w-[18px] h-[18px]',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <rect x="4" y="4.5" width="5.5" height="3.2" rx="0.9" fill="currentColor" opacity="0.92" />
    <rect x="14.5" y="4.5" width="5.5" height="3.2" rx="0.9" fill="currentColor" opacity="0.92" />
    <rect
      x="2.2"
      y="7.4"
      width="19.6"
      height="12.2"
      rx="1.6"
      fill="currentColor"
    />
    <path
      d="M3.5 10.2H20.5"
      stroke="rgba(0,0,0,0.22)"
      strokeWidth="1.2"
    />
  </svg>
);

export const TixCurrencyIcon: React.FC<{ className?: string }> = ({
  className = 'w-[18px] h-[18px]',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M3 7.5C3 6.67 3.67 6 4.5 6H19.5C20.33 6 21 6.67 21 7.5V10C19.9 10 19 10.9 19 12C19 13.1 19.9 14 21 14V16.5C21 17.33 20.33 18 19.5 18H4.5C3.67 18 3 17.33 3 16.5V14C4.1 14 5 13.1 5 12C5 10.9 4.1 10 3 10V7.5Z"
      fill="currentColor"
    />
    <path
      d="M9 9.5H15M12 9.5V15"
      stroke="rgba(255,255,255,0.92)"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
  </svg>
);

export const AdminPanel: React.FC<AdminPanelProps> = ({ profile }) => {
  const [bricksInput, setBricksInput] = useState('1000');
  const [tixInput, setTixInput] = useState('1000');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isRubix16 = isRubix16Admin(profile.username);

  const parseAmount = (raw: string): number | null => {
    const cleaned = raw.replace(/,/g, '').trim();
    if (!/^\d+$/.test(cleaned)) return null;
    const val = Number.parseInt(cleaned, 10);
    if (!Number.isSafeInteger(val) || val <= 0 || val > MAX_CURRENCY_BALANCE) {
      return null;
    }
    return val;
  };

  const applyCurrencyGrant = async (
    bricksDelta: number,
    tixDelta: number,
    actionKey: string,
    description: string
  ) => {
    setBusyAction(actionKey);
    setSuccessMsg(null);
    setErrorMsg(null);

    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (bricksDelta !== 0) {
      payload.robux = Math.min(
        MAX_CURRENCY_BALANCE,
        Math.max(0, Math.floor(profile.robux + bricksDelta))
      );
    }

    if (tixDelta !== 0) {
      payload.tix = Math.min(
        MAX_CURRENCY_BALANCE,
        Math.max(0, Math.floor(profile.tix + tixDelta))
      );
    }

    const docPath = `users/${profile.uid}`;
    try {
      await updateDoc(doc(db, 'users', profile.uid), payload);
      setSuccessMsg(description);
    } catch (error) {
      setErrorMsg(
        'Could not update currency balance. Ensure your account has admin privileges.'
      );
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } finally {
      setBusyAction(null);
    }
  };

  const handleGiveBricksSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(bricksInput);
    if (amount === null) {
      setErrorMsg('Enter a whole number of Bricks greater than 0.');
      return;
    }
    await applyCurrencyGrant(
      amount,
      0,
      'bricks-custom',
      `Granted +${amount.toLocaleString()} Bricks to ${profile.username}.`
    );
  };

  const handleGiveTixSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(tixInput);
    if (amount === null) {
      setErrorMsg('Enter a whole number of Tix greater than 0.');
      return;
    }
    await applyCurrencyGrant(
      0,
      amount,
      'tix-custom',
      `Granted +${amount.toLocaleString()} Tix to ${profile.username}.`
    );
  };

  const handleResetStarter = async () => {
    setBusyAction('reset');
    setSuccessMsg(null);
    setErrorMsg(null);
    const docPath = `users/${profile.uid}`;
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        robux: STARTER_ROBUX,
        tix: STARTER_TIX,
        updatedAt: serverTimestamp(),
      });
      setSuccessMsg(
        `Reset ${profile.username}'s balance to ${STARTER_ROBUX} Bricks and ${STARTER_TIX} Tix.`
      );
    } catch (error) {
      setErrorMsg('Could not reset balances right now.');
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Classic 2016 Admin Panel Header */}
      <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.14)] p-5 sm:p-6 border-t-4 border-[#0074bd]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Shield className="w-6 h-6 text-[#0074bd] shrink-0" />
              <h1 className="text-[26px] font-light text-[#191919] leading-tight">
                Rubix16 Admin Panel
              </h1>
              {isRubix16 && <AdminBadge variant="inline" />}
            </div>
            <p className="text-[13.5px] text-[#606266]">
              Signed in as <strong className="text-[#191919]">{profile.username}</strong> · Grant yourself Bricks and classic Tix directly to your account.
            </p>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              void applyCurrencyGrant(
                1000,
                1000,
                'combo-1k',
                `Granted +1,000 Bricks and +1,000 Tix to ${profile.username}.`
              )
            }
            className="px-4 py-2 bg-[#0074bd] hover:bg-[#00619e] disabled:opacity-60 text-white text-[13.5px] font-semibold rounded-[2px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>{busyAction === 'combo-1k' ? 'Granting...' : '+1,000 Bricks & Tix'}</span>
          </button>
        </div>

        {/* Live Account Currency Balances */}
        <div className="mt-5 pt-4 border-t border-[#ececec] grid grid-cols-1 sm:grid-cols-2 gap-3.5 tabular-nums">
          <div className="bg-[#f7faf8] border border-[#d6eadf] rounded-[2px] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-[2px] bg-[#02b757] text-white flex items-center justify-center shrink-0">
                <BrickCurrencyIcon className="w-5 h-5" />
              </span>
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-[#606266]">
                  Current Bricks
                </div>
                <div className="text-[22px] font-bold text-[#028a42] leading-tight">
                  {profile.robux.toLocaleString()}
                </div>
              </div>
            </div>
            <span className="text-[12px] font-semibold text-[#028a42]">Bricks</span>
          </div>

          <div className="bg-[#fdfaf3] border border-[#f0dfc0] rounded-[2px] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-[2px] bg-[#d48b17] text-white flex items-center justify-center shrink-0">
                <TixCurrencyIcon className="w-5 h-5" />
              </span>
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-[#606266]">
                  Current Tix
                </div>
                <div className="text-[22px] font-bold text-[#b37008] leading-tight">
                  {profile.tix.toLocaleString()}
                </div>
              </div>
            </div>
            <span className="text-[12px] font-semibold text-[#b37008]">Tix</span>
          </div>
        </div>
      </section>

      {/* Inline Feedback Banners */}
      {successMsg && (
        <div className="bg-[#eefaf3] border border-[#b4e4c7] text-[#0b6e35] px-4 py-2.5 rounded-[2px] text-[13.5px] font-medium flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            aria-label="Dismiss success message"
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="bg-[#fff2f2] border border-[#f2b8b8] text-[#b81d1d] px-4 py-2.5 rounded-[2px] text-[13.5px] font-medium flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error message"
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Side-by-Side Currency Grant Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Grant Bricks Card */}
        <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <BrickCurrencyIcon className="w-5 h-5 text-[#02b757]" />
              <h2 className="text-[18px] font-semibold text-[#191919]">
                Give Yourself Bricks
              </h2>
            </div>
            <p className="text-[13px] text-[#606266]">
              Choose a quick amount or type a custom number of Bricks to add to{' '}
              <strong className="text-[#191919]">{profile.username}</strong>.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1 tabular-nums">
              {PRESET_AMOUNTS.map((amt) => {
                const key = `bricks-${amt}`;
                return (
                  <button
                    key={amt}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void applyCurrencyGrant(
                        amt,
                        0,
                        key,
                        `Granted +${amt.toLocaleString()} Bricks to ${profile.username}.`
                      )
                    }
                    className="py-2 px-3 bg-[#f2f4f5] hover:bg-[#e4f5ec] hover:border-[#02b757] hover:text-[#0b6e35] border border-[#d0d4d8] rounded-[2px] text-[13.5px] font-semibold text-[#393b3d] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === key ? 'Adding...' : `+${amt.toLocaleString()} Bricks`}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleGiveBricksSubmit} className="pt-3 border-t border-[#ececec] space-y-2.5">
            <label
              htmlFor="admin-bricks-amount"
              className="block text-[12.5px] font-semibold text-[#393b3d]"
            >
              Custom Bricks Amount
            </label>
            <div className="flex items-center gap-2">
              <input
                id="admin-bricks-amount"
                type="number"
                min={1}
                max={MAX_CURRENCY_BALANCE}
                step={1}
                value={bricksInput}
                onChange={(e) => setBricksInput(e.target.value)}
                className="flex-1 h-[36px] px-3 bg-white border border-[#b8b8b8] rounded-[2px] text-[14px] text-[#191919] focus:border-[#02b757] focus:outline-none tabular-nums"
              />
              <button
                type="submit"
                disabled={busyAction !== null}
                className="h-[36px] px-4 bg-[#02b757] hover:bg-[#00a250] disabled:opacity-60 text-white text-[13.5px] font-semibold rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {busyAction === 'bricks-custom' ? 'Granting...' : 'Give Bricks'}
              </button>
            </div>
          </form>
        </section>

        {/* Grant Tix Card */}
        <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <TixCurrencyIcon className="w-5 h-5 text-[#d48b17]" />
              <h2 className="text-[18px] font-semibold text-[#191919]">
                Give Yourself Tix
              </h2>
            </div>
            <p className="text-[13px] text-[#606266]">
              Choose a quick amount or type a custom number of classic Tix to add to{' '}
              <strong className="text-[#191919]">{profile.username}</strong>.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1 tabular-nums">
              {PRESET_AMOUNTS.map((amt) => {
                const key = `tix-${amt}`;
                return (
                  <button
                    key={amt}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void applyCurrencyGrant(
                        0,
                        amt,
                        key,
                        `Granted +${amt.toLocaleString()} Tix to ${profile.username}.`
                      )
                    }
                    className="py-2 px-3 bg-[#f2f4f5] hover:bg-[#fdf3df] hover:border-[#d48b17] hover:text-[#9c5f04] border border-[#d0d4d8] rounded-[2px] text-[13.5px] font-semibold text-[#393b3d] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === key ? 'Adding...' : `+${amt.toLocaleString()} Tix`}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleGiveTixSubmit} className="pt-3 border-t border-[#ececec] space-y-2.5">
            <label
              htmlFor="admin-tix-amount"
              className="block text-[12.5px] font-semibold text-[#393b3d]"
            >
              Custom Tix Amount
            </label>
            <div className="flex items-center gap-2">
              <input
                id="admin-tix-amount"
                type="number"
                min={1}
                max={MAX_CURRENCY_BALANCE}
                step={1}
                value={tixInput}
                onChange={(e) => setTixInput(e.target.value)}
                className="flex-1 h-[36px] px-3 bg-white border border-[#b8b8b8] rounded-[2px] text-[14px] text-[#191919] focus:border-[#d48b17] focus:outline-none tabular-nums"
              />
              <button
                type="submit"
                disabled={busyAction !== null}
                className="h-[36px] px-4 bg-[#d48b17] hover:bg-[#bc790f] disabled:opacity-60 text-white text-[13.5px] font-semibold rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {busyAction === 'tix-custom' ? 'Granting...' : 'Give Tix'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Footer Utility Strip */}
      <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-[13px] text-[#606266]">
          All currency grants are saved immediately to your Firestore player record (cap: 1,000,000,000).
        </div>
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleResetStarter()}
          className="px-3.5 py-1.5 border border-[#c8ccd0] hover:bg-[#f2f4f5] disabled:opacity-60 text-[#393b3d] text-[12.5px] font-semibold rounded-[2px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset to Starter ({STARTER_ROBUX} Bricks / {STARTER_TIX} Tix)</span>
        </button>
      </section>
    </div>
  );
};
