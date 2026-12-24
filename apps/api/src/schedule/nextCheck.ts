import { isBrewDue, nextBrewAt, type Schedule } from './schedule.js';

/** The longest the Mac sleeps, so a changed schedule or a reprint is picked up within half a day. */
export const MAX_CHECK_SECONDS = 12 * 3600;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** The first time at or after `t` that is `minute` past a UTC hour. */
const atMinute = (t: number, minute: number): number => Math.ceil((t - minute * MINUTE) / HOUR) * HOUR + minute * MINUTE;

/**
 * Seconds until the print agent should next ask for work. `schedule` is null when nothing can be scheduled.
 * The hourly tick creates issues at :05 UTC, so the Mac is sent to :10: after the first tick at or past a coming
 * slot, or after the next tick when a slot is already due and not yet brewed.
 */
export function nextCheckSeconds(schedule: Schedule | null, lastBrewAt: Date | null, now: Date): number {
  if (!schedule) return MAX_CHECK_SECONDS;
  let check: number;
  if (isBrewDue(schedule, lastBrewAt, now)) {
    check = atMinute(now.getTime() + 1, 10); // strictly after now
  } else {
    const slot = nextBrewAt(schedule, now);
    if (!slot) return MAX_CHECK_SECONDS;
    check = atMinute(slot.getTime(), 5) + 5 * MINUTE;
  }
  return Math.min(Math.ceil((check - now.getTime()) / 1000), MAX_CHECK_SECONDS);
}
