import React from 'react';

interface Rubix16LogoProps {
  variant?: 'hero' | 'navbar' | 'icon';
  className?: string;
}

export const Rubix16Logo: React.FC<Rubix16LogoProps> = ({
  variant = 'hero',
  className = '',
}) => {
  if (variant === 'icon') {
    return (
      <svg
        viewBox="0 0 36 36"
        role="img"
        aria-label="Rubix16"
        className={`w-[28px] h-[28px] shrink-0 select-none ${className}`}
      >
        <text
          x="6"
          y="29"
          transform="rotate(-8 18 18)"
          fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="28"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="5"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          R
        </text>
      </svg>
    );
  }

  if (variant === 'navbar') {
    return (
      <span
        className={`inline-flex items-center font-display-rubix font-extrabold tracking-tight text-white text-[22px] leading-none select-none whitespace-nowrap shrink-0 ${className}`}
        aria-label="Rubix16"
      >
        <span className="inline-block -rotate-2">R</span>
        <span className="inline-block rotate-1 relative">
          <span className="block absolute -top-[4px] left-[1px] right-[1px] h-[2.5px] bg-white rounded-[1px]" />
          U
        </span>
        <span className="inline-block -rotate-1">B</span>
        <span className="inline-block rotate-2">I</span>
        <span className="inline-block -rotate-2">X</span>
        <span className="inline-block rotate-2 ml-0.5 text-[#a8dcff]">1</span>
        <span className="inline-block -rotate-1 text-[#a8dcff]">6</span>
      </span>
    );
  }

  return (
    <svg
      viewBox="0 0 540 132"
      role="img"
      aria-label="RUBIX16"
      className={`w-full max-w-[460px] h-auto select-none overflow-visible drop-shadow-[0_4px_6px_rgba(0,0,0,0.35)] ${className}`}
    >
      <defs>
        <filter id="rubix-depth" x="-10%" y="-15%" width="120%" height="135%">
          <feDropShadow dx="0" dy="4" stdDeviation="2.5" floodColor="#7a0d08" floodOpacity="0.45" />
        </filter>
      </defs>

      <g filter="url(#rubix-depth)">
        {/* Signature 2016 playful red-outlined white macron bar over the U */}
        <rect
          x="105"
          y="10"
          width="54"
          height="13"
          rx="2"
          transform="rotate(-5 132 16)"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="10"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        />

        {/* Individual tilted chunky 2016-era block letters */}
        <text
          x="18"
          y="108"
          transform="rotate(-4 52 72)"
          fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="94"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="16"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          R
        </text>
        <text
          x="93"
          y="112"
          transform="rotate(3 128 74)"
          fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="94"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="16"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          U
        </text>
        <text
          x="174"
          y="106"
          transform="rotate(-3 206 72)"
          fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="94"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="16"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          B
        </text>
        <text
          x="248"
          y="110"
          transform="rotate(4 268 72)"
          fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="94"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="16"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          I
        </text>
        <text
          x="284"
          y="108"
          transform="rotate(-4 322 72)"
          fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="94"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="16"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          X
        </text>
        <text
          x="368"
          y="112"
          transform="rotate(5 398 72)"
          fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="94"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="16"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          1
        </text>
        <text
          x="426"
          y="107"
          transform="rotate(-3 460 72)"
          fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="94"
          fill="#ffffff"
          stroke="#e2231a"
          strokeWidth="16"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          6
        </text>
      </g>
    </svg>
  );
};
