import React, { useState } from 'react';
import { X } from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onLoginWithGoogle: () => Promise<void>;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  isSubmitting,
  errorMessage,
  onClose,
  onLoginWithGoogle,
}) => {
  const [usernameHint, setUsernameHint] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onLoginWithGoogle();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[390px] bg-white rounded-[3px] shadow-xl border border-[#d8d8d8] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e3e3e3]">
          <h2
            id="login-modal-title"
            className="text-[20px] font-light tracking-[0.02em] text-[#393b3d]"
          >
            LOG IN TO RUBIX16
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="p-1.5 text-[#757575] hover:text-[#393b3d] rounded-[3px] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-[14px] text-[#606266] leading-snug">
            Sign back in with the Google account linked to your Rubix16 profile.
          </p>

          <div>
            <label htmlFor="login-username-hint" className="sr-only">
              Rubix16 Username (optional)
            </label>
            <input
              id="login-username-hint"
              type="text"
              value={usernameHint}
              onChange={(e) => setUsernameHint(e.target.value)}
              placeholder="Username (optional reminder)"
              maxLength={20}
              className="w-full h-[40px] px-3 text-[15px] text-[#393b3d] bg-white border border-[#b8b8b8] rounded-[3px] placeholder:text-[#b8b8b8] focus:border-[#00a2ff] focus:outline-none transition-colors"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="text-[13px] text-[#d82828] bg-[#fff2f2] border border-[#f5c2c2] rounded-[3px] px-3 py-2"
            >
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-[42px] bg-[#02b757] hover:bg-[#00a250] active:bg-[#008e45] disabled:opacity-65 text-white text-[15px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isSubmitting ? 'Signing In...' : 'Log In with Google'}
          </button>

          <p className="text-center text-[13px] text-[#757575]">
            New to Rubix16?{' '}
            <button
              type="button"
              onClick={onClose}
              className="text-[#00a2ff] hover:underline cursor-pointer"
            >
              Sign Up
            </button>
          </p>
        </form>
      </div>
    </div>
  );
};
