import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTimer, manualCheckMessage, MAX_OFFLINE_TICKS, nextDelayMs, POLL_MS } from '../src/poller';
import type { RunResult } from '../src/loop';

const result = (outcome: RunResult['outcome'], more: Partial<RunResult> = {}): RunResult => ({ outcome, pending: null, ...more });

describe('polling budget', () => {
  // Every poll is a server function call. Polling every minute got the Vercel account paused.
  it('falls back to 15 minutes', () => {
    expect(POLL_MS).toBe(15 * 60_000);
  });

  it("holds an offline issue no longer than the server's 30 minute print timeout", () => {
    expect((MAX_OFFLINE_TICKS - 1) * POLL_MS).toBeLessThanOrEqual(30 * 60_000);
  });
});

describe('nextDelayMs', () => {
  it('idle: sleeps as long as the server says', () => {
    expect(nextDelayMs(result('idle', { nextCheckSeconds: 43_200 }))).toBe(12 * 3_600_000);
  });

  it('idle from an older server: 15 minutes', () => {
    expect(nextDelayMs(result('idle'))).toBe(POLL_MS);
  });

  it('printed: looks again in a minute', () => {
    expect(nextDelayMs(result('printed'))).toBe(60_000);
  });

  it.each(['offline', 'failed', 'unauthorized'] as const)('%s: 15 minutes', (o) => {
    expect(nextDelayMs(result(o))).toBe(POLL_MS);
  });

  it('a thrown or discarded tick: 15 minutes', () => {
    expect(nextDelayMs(null)).toBe(POLL_MS);
  });
});

describe('createTimer', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const make = () => {
    const fire = vi.fn();
    const timer = createTimer(fire);
    timer.start();
    return { fire, timer };
  };

  it('fires once after the delay', () => {
    const { fire, timer } = make();
    timer.arm(1000);
    vi.advanceTimersByTime(10_000);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('re-arming replaces the timer, never stacks', () => {
    const { fire, timer } = make();
    timer.arm(1000);
    timer.arm(5000);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(4999);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fire).toHaveBeenCalledTimes(1);
  });

  it('stop cancels, and a tick that finishes afterwards cannot re-arm', () => {
    const { fire, timer } = make();
    timer.arm(1000);
    timer.stop();
    timer.arm(1000);
    vi.advanceTimersByTime(10_000);
    expect(fire).not.toHaveBeenCalled();
  });

  it('arms again after a restart', () => {
    const { fire, timer } = make();
    timer.stop();
    timer.start();
    timer.arm(1000);
    vi.advanceTimersByTime(1000);
    expect(fire).toHaveBeenCalledTimes(1);
  });
});

describe('manualCheckMessage', () => {
  it('says when there was nothing to print', () => {
    expect(manualCheckMessage(result('idle'))).toBe('Nothing to print right now');
    expect(manualCheckMessage(result('printed', { nothingToPrint: true }))).toBe('Nothing to print right now');
  });

  it('says when the server cannot be reached', () => {
    expect(manualCheckMessage(result('offline'))).toBe("Can't reach Paperbrew");
  });

  it.each(['printed', 'failed', 'unauthorized'] as const)('%s already notifies', (o) => {
    expect(manualCheckMessage(result(o))).toBeNull();
  });
});
