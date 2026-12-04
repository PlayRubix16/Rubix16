import type { BodyColors, BodyPartKey } from '../types/account';

export interface RobloxBrickColor {
  name: string;
  hex: string;
}

// Official 2016 Classic Roblox Noob default body colors
export const CLASSIC_NOOB_COLORS: BodyColors = {
  head: '#F5CD30', // Bright yellow
  torso: '#0D69AC', // Bright blue
  leftArm: '#F5CD30', // Bright yellow
  rightArm: '#F5CD30', // Bright yellow
  leftLeg: '#A4BD47', // Br. yellowish green
  rightLeg: '#A4BD47', // Br. yellowish green
};

export const BODY_PART_LABELS: { key: BodyPartKey; label: string }[] = [
  { key: 'head', label: 'Head' },
  { key: 'torso', label: 'Torso' },
  { key: 'leftArm', label: 'Left Arm' },
  { key: 'rightArm', label: 'Right Arm' },
  { key: 'leftLeg', label: 'Left Leg' },
  { key: 'rightLeg', label: 'Right Leg' },
];

// Authentic classic 2016 Roblox BrickColor swatch palette
export const ROBLOX_BRICK_COLORS: RobloxBrickColor[] = [
  // Row 1: Classic skin tones & yellows
  { name: 'Bright yellow', hex: '#F5CD30' },
  { name: 'Cool yellow', hex: '#FDEA8D' },
  { name: 'Brick yellow', hex: '#D7C59A' },
  { name: 'Light orange', hex: '#EAB892' },
  { name: 'Nougat', hex: '#CC8E69' },
  { name: 'Reddish brown', hex: '#694028' },
  // Row 2: Neutrals & greys
  { name: 'Institutional white', hex: '#F8F8F8' },
  { name: 'Light stone grey', hex: '#E5E4DF' },
  { name: 'Medium stone grey', hex: '#A3A2A5' },
  { name: 'Dark stone grey', hex: '#635F62' },
  { name: 'Black', hex: '#1B2A35' },
  { name: 'Really black', hex: '#111111' },
  // Row 3: Reds & oranges
  { name: 'Bright red', hex: '#C4281C' },
  { name: 'Really red', hex: '#FF0000' },
  { name: 'Crimson', hex: '#970000' },
  { name: 'Maroon', hex: '#750000' },
  { name: 'Bright orange', hex: '#DA8541' },
  { name: 'Deep orange', hex: '#FFAF00' },
  // Row 4: Greens
  { name: 'Br. yellowish green', hex: '#A4BD47' },
  { name: 'Lime green', hex: '#00FF00' },
  { name: 'Bright green', hex: '#4B974B' },
  { name: 'Dark green', hex: '#287F47' },
  { name: 'Earth green', hex: '#27462D' },
  { name: 'Mint', hex: '#B1E5A6' },
  // Row 5: Blues & teals
  { name: 'Bright blue', hex: '#0D69AC' },
  { name: 'Really blue', hex: '#0000FF' },
  { name: 'Cyan', hex: '#0989CF' },
  { name: 'Pastel Blue', hex: '#80BBDB' },
  { name: 'Sand blue', hex: '#74869D' },
  { name: 'Navy blue', hex: '#002060' },
  // Row 6: Purples & pinks
  { name: 'Bright violet', hex: '#6B327C' },
  { name: 'Royal purple', hex: '#6225D1' },
  { name: 'Lavender', hex: '#8C5B9F' },
  { name: 'Hot pink', hex: '#FF00BF' },
  { name: 'Pink', hex: '#FF66CC' },
  { name: 'Carnation pink', hex: '#FF98DC' },
];

const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_PATTERN.test(value);
}

export function resolveBodyColors(raw?: Partial<BodyColors> | null): BodyColors {
  return {
    head: isValidHexColor(raw?.head) ? raw.head.toUpperCase() : CLASSIC_NOOB_COLORS.head,
    torso: isValidHexColor(raw?.torso) ? raw.torso.toUpperCase() : CLASSIC_NOOB_COLORS.torso,
    leftArm: isValidHexColor(raw?.leftArm)
      ? raw.leftArm.toUpperCase()
      : CLASSIC_NOOB_COLORS.leftArm,
    rightArm: isValidHexColor(raw?.rightArm)
      ? raw.rightArm.toUpperCase()
      : CLASSIC_NOOB_COLORS.rightArm,
    leftLeg: isValidHexColor(raw?.leftLeg)
      ? raw.leftLeg.toUpperCase()
      : CLASSIC_NOOB_COLORS.leftLeg,
    rightLeg: isValidHexColor(raw?.rightLeg)
      ? raw.rightLeg.toUpperCase()
      : CLASSIC_NOOB_COLORS.rightLeg,
  };
}

export function getBrickColorName(hex: string): string {
  const upper = hex.toUpperCase();
  const match = ROBLOX_BRICK_COLORS.find((c) => c.hex.toUpperCase() === upper);
  return match ? match.name : upper;
}

export function getBodyColorsKey(colors: BodyColors): string {
  return `${colors.head}|${colors.torso}|${colors.leftArm}|${colors.rightArm}|${colors.leftLeg}|${colors.rightLeg}`;
}
