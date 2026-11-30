/**
 * Calendar-date helpers. Dates are plain `YYYY-MM-DD` strings (no time zone),
 * so a movement keeps the day the user meant regardless of where the device is.
 * All arithmetic is done in UTC to stay free of DST artefacts.
 */

export type ISODate = string;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export interface YMD {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidISODate(value: string): boolean {
  const m = ISO_DATE_RE.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function parseISODate(value: ISODate): YMD {
  const m = ISO_DATE_RE.exec(value);
  if (!m || !isValidISODate(value)) throw new RangeError(`Invalid ISO date: ${value}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function toISODate(year: number, month: number, day: number): ISODate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function toUtcMs(date: ISODate): number {
  const { year, month, day } = parseISODate(date);
  return Date.UTC(year, month - 1, day);
}

function fromUtcMs(ms: number): ISODate {
  const d = new Date(ms);
  return toISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromUtcMs(toUtcMs(date) + days * MS_PER_DAY);
}

/** Whole days from `a` to `b` (positive when `b` is later). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / MS_PER_DAY);
}

/**
 * Adds calendar months keeping the requested day-of-month when possible and
 * clamping to the last day of the target month otherwise (31 Jan + 1 month = 28/29 Feb).
 */
export function addMonthsClamped(year: number, month: number, anchorDay: number, months: number): ISODate {
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return toISODate(y, m, Math.min(anchorDay, daysInMonth(y, m)));
}

export function compareDates(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0; // ISO strings sort chronologically
}

export function minDate(a: ISODate, b: ISODate): ISODate {
  return a <= b ? a : b;
}

export function maxDate(a: ISODate, b: ISODate): ISODate {
  return a >= b ? a : b;
}

/** `YYYY-MM` month key of a date. */
export function monthKey(date: ISODate): string {
  return date.slice(0, 7);
}

export function startOfMonth(date: ISODate): ISODate {
  const { year, month } = parseISODate(date);
  return toISODate(year, month, 1);
}

export function endOfMonth(date: ISODate): ISODate {
  const { year, month } = parseISODate(date);
  return toISODate(year, month, daysInMonth(year, month));
}

/** First day of the month that is `months` away from `date`'s month. */
export function shiftMonth(date: ISODate, months: number): ISODate {
  const { year, month } = parseISODate(date);
  return addMonthsClamped(year, month, 1, months);
}

export function shiftYear(date: ISODate, years: number): ISODate {
  const { year, month, day } = parseISODate(date);
  return addMonthsClamped(year, month, day, years * 12);
}

/** Day of week, 0 = Sunday. */
export function weekday(date: ISODate): number {
  return new Date(toUtcMs(date)).getUTCDay();
}

/** Today's calendar date in the device's local time zone. */
export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export interface DateRange {
  from: ISODate;
  to: ISODate; // inclusive
}

export function inRange(date: ISODate, range: DateRange): boolean {
  return date >= range.from && date <= range.to;
}

export function rangeDays(range: DateRange): number {
  return diffDays(range.from, range.to) + 1;
}
