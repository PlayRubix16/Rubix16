import React from 'react';

interface GenderIconProps {
  selected: boolean;
}

export const FemaleGenderIcon: React.FC<GenderIconProps> = ({ selected }) => {
  const strokeColor = selected ? '#00a2ff' : '#a0a0a0';
  const fillBg = selected ? '#eef8ff' : 'transparent';

  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="transition-transform duration-150"
    >
      <circle
        cx="18"
        cy="18"
        r="16.5"
        fill={fillBg}
        stroke={strokeColor}
        strokeWidth="1.5"
      />
      <circle cx="18" cy="11.2" r="2.8" stroke={strokeColor} strokeWidth="1.4" />
      <path
        d="M14.4 16.2C14.8 15.2 15.8 14.8 18 14.8C20.2 14.8 21.2 15.2 21.6 16.2L23.5 22.8H20.3V28.2H15.7V22.8H12.5L14.4 16.2Z"
        stroke={strokeColor}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const MaleGenderIcon: React.FC<GenderIconProps> = ({ selected }) => {
  const strokeColor = selected ? '#00a2ff' : '#a0a0a0';
  const fillBg = selected ? '#eef8ff' : 'transparent';

  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="transition-transform duration-150"
    >
      <circle
        cx="18"
        cy="18"
        r="16.5"
        fill={fillBg}
        stroke={strokeColor}
        strokeWidth="1.5"
      />
      <circle cx="18" cy="11.2" r="2.8" stroke={strokeColor} strokeWidth="1.4" />
      <path
        d="M13.8 15.8C13.8 15 14.6 14.8 18 14.8C21.4 14.8 22.2 15 22.2 15.8V21.5H20.5V28.2H15.5V21.5H13.8V15.8Z"
        stroke={strokeColor}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
};
