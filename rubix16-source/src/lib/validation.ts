import type { MonthOption } from '../types/account';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;
export const USERNAME_LOWER_PATTERN = /^[a-z0-9_]+$/;
export const PASSWORD_MIN_LENGTH = 8;
export const BLURB_MAX_LENGTH = 200;
export const BIRTH_YEAR_MIN = 1920;
export const BIRTH_YEAR_MAX = 2026;
export const STARTER_ROBUX = 15;
export const STARTER_TIX = 10;

export const MONTHS: { value: MonthOption; label: string; days: number }[] = [
  { value: 'Jan', label: 'January', days: 31 },
  { value: 'Feb', label: 'February', days: 29 },
  { value: 'Mar', label: 'March', days: 31 },
  { value: 'Apr', label: 'April', days: 30 },
  { value: 'May', label: 'May', days: 31 },
  { value: 'Jun', label: 'June', days: 30 },
  { value: 'Jul', label: 'July', days: 31 },
  { value: 'Aug', label: 'August', days: 31 },
  { value: 'Sep', label: 'September', days: 30 },
  { value: 'Oct', label: 'October', days: 31 },
  { value: 'Nov', label: 'November', days: 30 },
  { value: 'Dec', label: 'December', days: 31 },
];

export const YEARS: number[] = Array.from(
  { length: BIRTH_YEAR_MAX - BIRTH_YEAR_MIN + 1 },
  (_, index) => BIRTH_YEAR_MAX - index
);

export function getMaxDaysInMonth(month: MonthOption | '', yearStr: string): number {
  if (!month) return 31;
  const entry = MONTHS.find((m) => m.value === month);
  if (!entry) return 31;
  if (month !== 'Feb') return entry.days;
  const year = Number(yearStr);
  if (!year || Number.isNaN(year)) return 29;
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return isLeap ? 29 : 28;
}

export function validateUsernameFormat(raw: string): string | null {
  const value = raw.trim();
  if (!value) {
    return 'Please enter a username.';
  }
  if (value.length < USERNAME_MIN_LENGTH || value.length > USERNAME_MAX_LENGTH) {
    return `Username must be ${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters long.`;
  }
  if (!USERNAME_PATTERN.test(value)) {
    return 'Only letters, numbers, and underscores are allowed.';
  }
  if (value.startsWith('_') || value.endsWith('_')) {
    return 'Username cannot start or end with an underscore.';
  }
  if (value.includes('__')) {
    return 'Username cannot contain consecutive underscores.';
  }
  return null;
}

export function validatePasswordFormat(password: string, username: string): string | null {
  if (!password) {
    return 'Please enter a password.';
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (username.trim() && password.toLowerCase() === username.trim().toLowerCase()) {
    return 'Password cannot be the same as your username.';
  }
  return null;
}

export function validateBirthday(
  month: MonthOption | '',
  dayStr: string,
  yearStr: string
): string | null {
  if (!month || !dayStr || !yearStr) {
    return 'Please select your complete birthday.';
  }
  const day = Number(dayStr);
  const year = Number(yearStr);
  if (!Number.isInteger(day) || !Number.isInteger(year)) {
    return 'Please select a valid birthday.';
  }
  if (year < BIRTH_YEAR_MIN || year > BIRTH_YEAR_MAX) {
    return 'Please select a valid birth year.';
  }
  const maxDays = getMaxDaysInMonth(month, yearStr);
  if (day < 1 || day > maxDays) {
    return 'Invalid calendar date for the selected month.';
  }
  return null;
}

export function sanitizeBlurb(raw: string): string {
  return raw.trim().slice(0, BLURB_MAX_LENGTH);
}
