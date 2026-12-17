/**
 * Pure date & budget cycle helpers (Payday 1-31 & 14-day prorated math).
 */

export interface PaydayPeriod {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  cycleMonth: string; // YYYY-MM (anchor month of the period start)
  totalDays: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function clampDayToMonth(year: number, month1Based: number, day: number): number {
  return Math.min(Math.max(1, day), daysInMonth(year, month1Based));
}

export function formatYMD(year: number, month1Based: number, day: number): string {
  return `${year}-${pad2(month1Based)}-${pad2(day)}`;
}

/**
 * Given a reference date (YYYY-MM-DD) and payday (1..31), returns the active period.
 */
export function getPaydayPeriodForDate(referenceYMD: string, payday: number): PaydayPeriod {
  const [y, m, d] = referenceYMD.split("-").map(Number);
  const clampedThisMonth = clampDayToMonth(y, m, payday);

  let startYear = y;
  let startMonth = m;
  let startDay = clampedThisMonth;

  if (d < clampedThisMonth) {
    startMonth = m - 1;
    if (startMonth < 1) {
      startMonth = 12;
      startYear = y - 1;
    }
    startDay = clampDayToMonth(startYear, startMonth, payday);
  }

  let nextMonth = startMonth + 1;
  let nextYear = startYear;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear = startYear + 1;
  }
  const nextStartDay = clampDayToMonth(nextYear, nextMonth, payday);

  const startMs = Date.UTC(startYear, startMonth - 1, startDay);
  const nextStartMs = Date.UTC(nextYear, nextMonth - 1, nextStartDay);
  const endDateObj = new Date(nextStartMs - 86_400_000);

  const startDate = formatYMD(startYear, startMonth, startDay);
  const endDate = formatYMD(
    endDateObj.getUTCFullYear(),
    endDateObj.getUTCMonth() + 1,
    endDateObj.getUTCDate()
  );
  const totalDays = Math.round((nextStartMs - startMs) / 86_400_000);

  return {
    startDate,
    endDate,
    cycleMonth: `${startYear}-${pad2(startMonth)}`,
    totalDays,
  };
}

/**
 * Shift a YYYY-MM cycle anchor by `offsetMonths` (-1, +1, etc.) and compute its payday period.
 */
export function getPaydayPeriodByCycleMonth(cycleMonth: string, payday: number): PaydayPeriod {
  const [y, m] = cycleMonth.split("-").map(Number);
  const startDay = clampDayToMonth(y, m, payday);
  return getPaydayPeriodForDate(formatYMD(y, m, startDay), payday);
}

export function shiftCycleMonth(cycleMonth: string, offset: number): string {
  const [y, m] = cycleMonth.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

/**
 * Count inclusive overlapping days between [aStart, aEnd] and [bStart, bEnd] (YYYY-MM-DD).
 */
export function countOverlappingDays(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): number {
  const start = aStart > bStart ? aStart : bStart;
  const end = aEnd < bEnd ? aEnd : bEnd;
  if (start > end) return 0;
  const sMs = Date.parse(`${start}T00:00:00Z`);
  const eMs = Date.parse(`${end}T00:00:00Z`);
  return Math.floor((eMs - sMs) / 86_400_000) + 1;
}

/**
 * Prorate a 14-day budget limit for a monthly period summary:
 * limit * (activeDaysInPeriod / 14)
 */
export function prorate14DayBudget(
  limitAmount: number,
  cycleStart: string,
  cycleEnd: string,
  periodStart: string,
  periodEnd: string
): number {
  const overlapDays = countOverlappingDays(cycleStart, cycleEnd, periodStart, periodEnd);
  if (overlapDays <= 0) return 0;
  return Number(((limitAmount * overlapDays) / 14).toFixed(2));
}
