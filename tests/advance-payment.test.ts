import { describe, it, expect } from 'vitest';
import { sessionPriceAtOpen, finalizeSessionTotals, computeShiftTotals } from '../src/lib/calculations';
import type { GameSession } from '../src/types';

const settings = { gracePeriodMinutes: 0, minimumCharge: 0 };

describe('paid in advance', () => {
  it('charges the full booked time for a fixed session', () => {
    expect(sessionPriceAtOpen(100, 'fixed', 60)).toBe(100);
    expect(sessionPriceAtOpen(100, 'fixed', 30)).toBe(50);
    expect(sessionPriceAtOpen(100, 'fixed', 120)).toBe(200);
  });

  it('charges one hour for an open session', () => {
    expect(sessionPriceAtOpen(100, 'open')).toBe(100);
    expect(sessionPriceAtOpen(30, 'open')).toBe(30);
  });

  it('deducts the advance from the total at close', () => {
    const start = new Date('2026-12-29T10:00:00.000Z').getTime();
    const session = {
      startTime: new Date(start).toISOString(),
      endTime: new Date(start + 60 * 60_000).toISOString(),
      hourlyRate: 100,
      orders: [],
      discount: 0,
      sessionType: 'fixed' as const,
      plannedMinutes: 60,
      paidInAdvance: 100,
    };
    const totals = finalizeSessionTotals(session, settings);
    expect(totals.grandTotal).toBe(100);
    expect(totals.paidInAdvance).toBe(100);
    expect(totals.balanceDue).toBe(0);
  });

  it('leaves a remainder when the session ran past what was paid', () => {
    const start = new Date('2026-12-29T10:00:00.000Z').getTime();
    const session = {
      startTime: new Date(start).toISOString(),
      endTime: new Date(start + 120 * 60_000).toISOString(),
      hourlyRate: 100,
      orders: [],
      discount: 0,
      sessionType: 'open' as const,
      paidInAdvance: 100,
    };
    const totals = finalizeSessionTotals(session, settings);
    expect(totals.grandTotal).toBe(200);
    expect(totals.balanceDue).toBe(100);
  });

  it('splits the shift between advance and counter money', () => {
    const shift = { id: 's', openedAt: '2026-12-29T08:00:00.000Z', cashierName: 'A', startingCash: 0, status: 'open' as const };
    const sessions = [
      { id: 'a', status: 'completed', deviceId: 'd', deviceName: 'x', startTime: '2026-12-29T09:00:00.000Z', endTime: '2026-12-29T10:00:00.000Z', grandTotal: 100, paidInAdvance: 100, paymentMethod: 'cash', orders: [], discount: 0 } as unknown as GameSession,
      { id: 'b', status: 'completed', deviceId: 'd', deviceName: 'x', startTime: '2026-12-29T09:00:00.000Z', endTime: '2026-12-29T10:00:00.000Z', grandTotal: 200, paidInAdvance: 100, paymentMethod: 'cash', orders: [], discount: 0 } as unknown as GameSession,
    ];
    const totals = computeShiftTotals(sessions, [], shift as any);
    expect(totals.advanceCollected).toBe(200);
    expect(totals.collectedAtClose).toBe(100);
  });
});
