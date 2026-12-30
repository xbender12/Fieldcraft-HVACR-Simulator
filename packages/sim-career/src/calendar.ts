import { CareerCalendarState, Season } from '@hvac/schema';
import { DEFAULT_CLIMATE_REGION_ID } from './climateProfiles.js';

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
] as const;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

function monthLengths(year: number): readonly number[] {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
}

function dayOfYearToMonthDay(year: number, dayOfYear: number): { month: number; dayOfMonth: number } {
  const maxDay = daysInYear(year);
  let remaining = Math.max(1, Math.min(maxDay, Math.floor(dayOfYear)));
  const lengths = monthLengths(year);
  for (let m = 0; m < 12; m++) {
    if (remaining <= lengths[m]) {
      return { month: m + 1, dayOfMonth: remaining };
    }
    remaining -= lengths[m];
  }
  return { month: 12, dayOfMonth: 31 };
}

const DEFAULT_SEASON_DATE_LABELS: Record<Season, string> = {
  spring: 'Apr 15',
  summer: 'Jul 15',
  fall: 'Oct 15',
  winter: 'Jan 15'
};

/**
 * Maps a 1-indexed calendar month (1..12) to a meteorological/service season.
 */
export function seasonFromMonth(month: number): Season {
  const m = Math.max(1, Math.min(12, Math.floor(month)));
  if (m >= 3 && m <= 5) return 'spring'; // Mar .. May
  if (m >= 6 && m <= 8) return 'summer'; // Jun .. Aug
  if (m >= 9 && m <= 11) return 'fall'; // Sep .. Nov
  return 'winter'; // Dec .. Feb
}

/**
 * Parses a YYYY-MM-DD calendar date string into validated numeric year, month (1..12), and dayOfMonth.
 * Returns null if malformed or out-of-range (respects leap years for Feb 29).
 */
export function parseDateIso(
  dateIso: string
): { year: number; month: number; dayOfMonth: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateIso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const dayOfMonth = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(dayOfMonth)) {
    return null;
  }
  if (month < 1 || month > 12) return null;
  const maxDay = monthLengths(year)[month - 1];
  if (dayOfMonth < 1 || dayOfMonth > maxDay) return null;
  return { year, month, dayOfMonth };
}

/**
 * Derives the meteorological season deterministically from an ISO calendar date (`YYYY-MM-DD`).
 */
export function seasonFromDateIso(dateIso: string): Season {
  const parsed = parseDateIso(dateIso);
  if (!parsed) return 'summer';
  return seasonFromMonth(parsed.month);
}

/**
 * Formats an ISO calendar date (`YYYY-MM-DD`) as a short label like "Dec 26" or "Feb 29".
 */
export function formatDateIsoLabel(dateIso: string): string | undefined {
  const parsed = parseDateIso(dateIso);
  if (!parsed) return undefined;
  return `${MONTH_SHORT_NAMES[parsed.month - 1]} ${parsed.dayOfMonth}`;
}

/**
 * Returns a canonical mid-season calendar date label (e.g. "Oct 15" for fall) when
 * no explicit calendar date is supplied or when a Sandbox season override is applied.
 */
export function defaultDateLabelForSeason(season: Season): string {
  return DEFAULT_SEASON_DATE_LABELS[season];
}

/**
 * Parses a short calendar label like "Jun 16" or "Feb 29" into its meteorological season.
 * Returns null if the label does not start with a recognized 3-letter month name.
 */
export function seasonFromDateLabel(dateLabel?: string): Season | null {
  if (!dateLabel) return null;
  const match = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\b/i.exec(
    dateLabel.trim()
  );
  if (!match) return null;
  const monPrefix = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
  const idx = MONTH_SHORT_NAMES.indexOf(monPrefix as (typeof MONTH_SHORT_NAMES)[number]);
  if (idx < 0) return null;
  return seasonFromMonth(idx + 1);
}

/**
 * Returns true when `dateLabel` parses to a calendar month that belongs to `season`.
 */
export function isDateLabelConsistentWithSeason(
  dateLabel: string | undefined,
  season: Season
): boolean {
  const labelSeason = seasonFromDateLabel(dateLabel);
  return labelSeason !== null && labelSeason === season;
}

/**
 * Maps a 1-indexed calendar day of year (1..366) to a meteorological/service season.
 * Pass `year` so leap years (e.g. 2028) classify Feb 29 (day 60) accurately as winter.
 */
export function seasonFromDayOfYear(dayOfYear: number, year?: number): Season {
  if (typeof year === 'number' && Number.isFinite(year)) {
    const { month } = dayOfYearToMonthDay(year, dayOfYear);
    return seasonFromMonth(month);
  }
  const d = Math.max(1, Math.min(366, Math.floor(dayOfYear)));
  if (d >= 60 && d <= 151) return 'spring'; // Mar 1 .. May 31 (non-leap)
  if (d >= 152 && d <= 243) return 'summer'; // Jun 1 .. Aug 31 (non-leap)
  if (d >= 244 && d <= 334) return 'fall'; // Sep 1 .. Nov 30 (non-leap)
  return 'winter'; // Dec 1 .. Feb 28 (non-leap)
}

/**
 * Formats a calendar year and 1-indexed dayOfYear as a short label like "Jun 15".
 */
export function formatCalendarDate(year: number, dayOfYear: number): string {
  const { month, dayOfMonth } = dayOfYearToMonthDay(year, dayOfYear);
  return `${MONTH_SHORT_NAMES[month - 1]} ${dayOfMonth}`;
}

/**
 * Creates the starting career calendar aligned with peak summer AC service season (Jun 15, Day 1).
 */
export function createInitialCareerCalendar(
  regionId: string = DEFAULT_CLIMATE_REGION_ID
): CareerCalendarState {
  const year = 2026;
  const dayOfYear = 166; // Jun 15, 2026
  const { month, dayOfMonth } = dayOfYearToMonthDay(year, dayOfYear);
  return {
    year,
    dayOfYear,
    inGameDay: 1,
    month,
    dayOfMonth,
    season: seasonFromMonth(month),
    dateLabel: formatCalendarDate(year, dayOfYear),
    regionId
  };
}

/**
 * Advances a career calendar smoothly across months, seasons, and years.
 */
export function advanceCareerCalendar(
  cal: CareerCalendarState,
  days = 1
): CareerCalendarState {
  const step = Math.max(0, Math.floor(days));
  let year = cal.year;
  let dayOfYear = Math.max(1, Math.floor(cal.dayOfYear)) + step;

  while (dayOfYear > daysInYear(year)) {
    dayOfYear -= daysInYear(year);
    year += 1;
  }

  const { month, dayOfMonth } = dayOfYearToMonthDay(year, dayOfYear);
  return {
    ...cal,
    year,
    dayOfYear,
    inGameDay: cal.inGameDay + step,
    month,
    dayOfMonth,
    season: seasonFromMonth(month),
    dateLabel: formatCalendarDate(year, dayOfYear)
  };
}
