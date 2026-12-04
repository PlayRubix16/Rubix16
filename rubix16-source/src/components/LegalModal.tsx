import React from 'react';
import { X } from 'lucide-react';

export type LegalModalType = 'terms' | 'privacy' | 'about' | 'help' | null;

interface LegalModalProps {
  activeModal: LegalModalType;
  onClose: () => void;
}

const MODAL_CONTENT: Record<
  Exclude<LegalModalType, null>,
  { title: string; paragraphs: string[] }
> = {
  terms: {
    title: 'Rubix16 Terms of Use',
    paragraphs: [
      'Welcome to Rubix16, a fan-built 2016-era blocky virtual world revival. By creating an account, you agree to treat other players with respect, choose an appropriate username, and never share personal identifying information.',
      'Usernames must be 3 to 20 characters using only letters, numbers, and underscores. Accounts are secured via Google sign-in and stored in the Rubix16 cloud database.',
      'Starter virtual currency (15 Bricks and 10 Tix) has no real-world monetary value and is used exclusively inside Rubix16 community features.',
    ],
  },
  privacy: {
    title: 'Rubix16 Privacy Policy',
    paragraphs: [
      'Rubix16 stores only the profile details you explicitly enter during signup (your chosen username, birthday, optional avatar gender, and profile blurb) linked to your authenticated user ID.',
      'Your birthday and private account profile are restricted by database security rules so only your own authenticated account can read them. We never store your signup password field in plain text.',
      'Your chosen username is stored in a public uniqueness index solely to prevent duplicate Rubix16 usernames.',
    ],
  },
  about: {
    title: 'About Rubix16',
    paragraphs: [
      'Rubix16 celebrates the unmistakable 2016 era of blocky social sandbox gaming — crisp Source Sans typography, classic blue navigation bars, starter Tix & Bricks, and creative community worlds.',
      'Create your account now to lock in your classic Rubix16 username and starter profile as new revival pages roll out.',
    ],
  },
  help: {
    title: 'Rubix16 Signup Help',
    paragraphs: [
      'To create your Rubix16 account, pick your birthday, choose an available username (3–20 letters, numbers, or underscores), enter a password of at least 8 characters, and optionally select an avatar gender.',
      'When you click Sign Up, a Google Sign-In window opens to verify and secure your persistent Rubix16 cloud account. Returning players can use the top-right Log In button anytime.',
    ],
  },
};

export const LegalModal: React.FC<LegalModalProps> = ({ activeModal, onClose }) => {
  if (!activeModal) return null;
  const content = MODAL_CONTENT[activeModal];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-[3px] shadow-xl border border-[#d8d8d8] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e3e3e3]">
          <h2 id="legal-modal-title" className="text-lg font-semibold text-[#393b3d]">
            {content.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-[#757575] hover:text-[#393b3d] rounded-[3px] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-3.5 text-[15px] leading-relaxed text-[#4f5256]">
          {content.paragraphs.map((paragraph, idx) => (
            <p key={idx}>{paragraph}</p>
          ))}
        </div>

        <div className="px-6 py-3.5 bg-[#f7f8f9] border-t border-[#e3e3e3] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-sm font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
