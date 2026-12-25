/**
 * @file Calendar dates in Indian Standard Time, as "YYYY-MM-DD" strings.
 *
 * Connected to: used by `recovery/engine` (re-attempt rules), `ConversationService`
 * and `templates`.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Today's date in IST. */
export function todayIst(now: number = Date.now()): string {
  return new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The date `days` after `date`. */
export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** Day of week, 0 = Sunday. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}
