import { describe, expect, it } from 'vitest';
import { nextCheckSeconds } from '../src/schedule/nextCheck.js';

const at = (iso: string) => new Date(`2026-12-24T${iso}Z`);
const daily = (hour: number, timezone = 'UTC') => ({ days: [0, 1, 2, 3, 4, 5, 6], hour, timezone });
const H12 = 12 * 3600;

describe('nextCheckSeconds', () => {
  it('a future slot: ten past the hour, after the hh:05 tick that creates the issue', () => {
    expect(nextCheckSeconds(daily(7), null, at('00:00:00'))).toBe(7 * 3600 + 600);
  });

  it.each([
    ['Asia/Kolkata', 'a :30 slot'], // 13:00 local = 07:30 UTC
    ['Asia/Kathmandu', 'a :15 slot'], // 13:00 local = 07:15 UTC
  ])('%s (%s): waits for the first tick after the slot', (zone) => {
    expect(nextCheckSeconds(daily(13, zone), null, at('06:00:00'))).toBe(2 * 3600 + 600); // 08:10
  });

  it.each([
    ['07:02:00', 8 * 60], // 07:10
    ['07:40:00', 30 * 60], // 08:10
    ['07:10:00', 3600], // strictly after now: 08:10
  ])('a due slot not yet brewed, at %s: the next hh:10', (now, seconds) => {
    expect(nextCheckSeconds(daily(7), null, at(now))).toBe(seconds);
  });

  it('a brewed slot waits for the next one', () => {
    expect(nextCheckSeconds(daily(20), at('20:05:00'), at('20:06:00'))).toBe(H12);
    expect(nextCheckSeconds(daily(7), at('07:05:00'), at('21:00:00'))).toBe(10 * 3600 + 600);
  });

  it('a slot past its window is skipped', () => {
    expect(nextCheckSeconds(daily(7), null, at('21:00:00'))).toBe(10 * 3600 + 600);
  });

  it('rounds up, so the Mac never calls early', () => {
    expect(nextCheckSeconds(daily(7), null, at('06:59:59.500'))).toBe(601);
  });

  it.each([
    ['a far slot', daily(7)],
    ['no schedule', null],
    ['no days', { days: [], hour: 7, timezone: 'UTC' }],
  ])('%s: 12 hours', (_n, schedule) => {
    expect(nextCheckSeconds(schedule, at('07:05:00'), at('08:00:00'))).toBe(H12);
  });
});
