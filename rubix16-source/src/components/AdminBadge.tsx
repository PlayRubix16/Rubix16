import React from 'react';

interface AdminBadgeProps {
  variant?: 'inline' | 'compact' | 'card';
  className?: string;
}

/**
 * Classic 2016 Roblox-inspired Rubix16 Administrator badge emblem.
 * Assigned exclusively to the official player account "Rubix16".
 */
export const AdminBadge: React.FC<AdminBadgeProps> = ({
  variant = 'inline',
  className = '',
}) => {
  if (variant === 'card') {
    return (
      <div
        className={`bg-white rounded-[2px] border border-[#dcdcdc] p-3.5 flex flex-col items-center text-center shadow-[0_1px_2px_rgba(0,0,0,0.08)] ${className}`}
      >
        <div className="w-[74px] h-[74px] flex items-center justify-center">
          <svg
            width="70"
            height="70"
            viewBox="0 0 70 70"
            fill="none"
            aria-hidden="true"
          >
            {/* Classic 2016 Shield & Ribbon Administrator Emblem */}
            <defs>
              <linearGradient id="rubixAdminShield" x1="8" y1="6" x2="62" y2="64" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1f85de" />
                <stop offset="55%" stopColor="#005fa3" />
                <stop offset="100%" stopColor="#003f70" />
              </linearGradient>
              <linearGradient id="rubixAdminRim" x1="10" y1="6" x2="60" y2="64" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ffe07d" />
                <stop offset="50%" stopColor="#e6a119" />
                <stop offset="100%" stopColor="#b56c00" />
              </linearGradient>
            </defs>
            <path
              d="M35 5 L59 14 V33 C59 49.2 48.5 60.4 35 65 C21.5 60.4 11 49.2 11 33 V14 L35 5 Z"
              fill="url(#rubixAdminShield)"
              stroke="url(#rubixAdminRim)"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M35 12 L53 18.8 V32.8 C53 45.2 45 53.8 35 57.6 C25 53.8 17 45.2 17 32.8 V18.8 L35 12 Z"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.5"
            />
            {/* Tilted classic Rubix16 R emblem */}
            <g transform="rotate(-10 35 35)">
              <rect
                x="23.5"
                y="22.5"
                width="23"
                height="23"
                rx="3"
                fill="#d92b2b"
                stroke="#ffffff"
                strokeWidth="2.4"
              />
              <text
                x="35"
                y="39.5"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="17"
                fontWeight="900"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                R
              </text>
            </g>
            {/* Top gold star */}
            <path
              d="M35 13.5 L36.6 17 L40.4 17.4 L37.5 19.9 L38.4 23.6 L35 21.6 L31.6 23.6 L32.5 19.9 L29.6 17.4 L33.4 17 Z"
              fill="#ffe07d"
            />
          </svg>
        </div>
        <div className="mt-2 text-[14px] font-semibold text-[#191919] leading-tight">
          Administrator
        </div>
        <div className="mt-0.5 text-[11.5px] text-[#757575] leading-snug">
          Official Rubix16 Admin
        </div>
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <span
        title="Rubix16 Administrator"
        aria-label="Rubix16 Administrator"
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 2 L21 5.5 V11.5 C21 17.2 17.1 21 12 22.5 C6.9 21 3 17.2 3 11.5 V5.5 L12 2 Z"
            fill="#0066b3"
            stroke="#f5c042"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <text
            x="12"
            y="15.8"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="11"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            R
          </text>
        </svg>
      </span>
    );
  }

  return (
    <span
      title="Official Rubix16 Administrator"
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#005fa3] border border-[#e6a825] rounded-[2px] text-white text-[10.5px] font-bold uppercase tracking-wide leading-none shadow-xs align-middle shrink-0 ${className}`}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2 L21 5.5 V11.5 C21 17.2 17.1 21 12 22.5 C6.9 21 3 17.2 3 11.5 V5.5 L12 2 Z"
          fill="#d92b2b"
          stroke="#ffe07d"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M12 6.8 L13.3 9.7 L16.5 10 L14.1 12.1 L14.8 15.2 L12 13.6 L9.2 15.2 L9.9 12.1 L7.5 10 L10.7 9.7 Z"
          fill="#ffe07d"
        />
      </svg>
      <span>Admin</span>
    </span>
  );
};
