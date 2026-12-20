import { toVietnamDateKey } from './task-rules';

function parseDateKeyToUtc(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDateKey(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

/**
 * Returns true if dateKey (YYYY-MM-DD) is Monday-Friday and not listed in holidays.
 */
export function isWorkingDay(dateKey: string, holidayKeys: Set<string>): boolean {
  const dt = parseDateKeyToUtc(dateKey);
  const dow = dt.getUTCDay(); // 0=Sun, 6=Sat
  if (dow === 0 || dow === 6) return false;
  return !holidayKeys.has(dateKey);
}

/**
 * Advances a date by `workingDays` business days (skipping Sat, Sun, and holidays).
 * Returns a Date anchored at 17:00 Vietnam time (UTC+7) on the target working day.
 */
export function addWorkingDays(
  startDate: Date | string,
  workingDays: number,
  holidayKeys: Set<string>,
): Date {
  const startKey = toVietnamDateKey(startDate);
  const cursor = parseDateKeyToUtc(startKey);
  let remaining = Math.max(0, Math.round(workingDays));

  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const key = formatUtcDateKey(cursor);
    if (isWorkingDay(key, holidayKeys)) {
      remaining--;
    }
  }

  return new Date(`${formatUtcDateKey(cursor)}T17:00:00+07:00`);
}

/**
 * Counts business days strictly after `fromDate` up to and including `toDate`.
 * Used by M07 Pause Clock when resuming a TTHC task (TC-CLOCK-01).
 */
export function countWorkingDaysBetween(
  fromDate: Date | string,
  toDate: Date | string,
  holidayKeys: Set<string>,
): number {
  const fromKey = toVietnamDateKey(fromDate);
  const toKey = toVietnamDateKey(toDate);
  if (toKey <= fromKey) return 0;

  const cursor = parseDateKeyToUtc(fromKey);
  const end = parseDateKeyToUtc(toKey);
  let count = 0;

  while (cursor < end) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (isWorkingDay(formatUtcDateKey(cursor), holidayKeys)) {
      count++;
    }
  }
  return count;
}

/**
 * Shifts a date forward by N calendar days (used when resuming a paused non-TTHC task).
 */
export function addCalendarDays(startDate: Date | string, days: number): Date {
  const startKey = toVietnamDateKey(startDate);
  const cursor = parseDateKeyToUtc(startKey);
  cursor.setUTCDate(cursor.getUTCDate() + Math.max(0, Math.round(days)));
  return new Date(`${formatUtcDateKey(cursor)}T17:00:00+07:00`);
}

export interface ProcedureStepDef {
  order: number;
  name: string;
  workingDays: number;
}

export interface ComputedStepDeadline extends ProcedureStepDef {
  dueDate: string;
}

/**
 * Computes exact per-step due dates for a TTHC procedure (PRD Section 4.2):
 * step[k].due = startDate + sum(step[1..k].workingDays) + pausedWorkingDays.
 */
export function computeProcedureStepDeadlines(
  startDate: Date | string,
  steps: ProcedureStepDef[],
  holidayKeys: Set<string>,
  pausedWorkingDays = 0,
): ComputedStepDeadline[] {
  let cumulative = Math.max(0, pausedWorkingDays);
  return steps.map((step) => {
    cumulative += step.workingDays;
    const due = addWorkingDays(startDate, cumulative, holidayKeys);
    return {
      ...step,
      dueDate: toVietnamDateKey(due),
    };
  });
}
