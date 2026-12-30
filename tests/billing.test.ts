import { describe, it, expect } from 'vitest';
import { finalizeSessionTotals } from '../src/lib/calculations';
import type { GameSession } from '../src/types';

const settings = { gracePeriodMinutes: 5, minimumCharge: 15 };
const START = new Date('2026-12-27T10:00:00.000Z').getTime();

function session(minutes: number, hourlyRate: number, extra: Partial<GameSession> = {}) {
  return {
    startTime: new Date(START).toISOString(),
    endTime: new Date(START + minutes * 60_000).toISOString(),
    hourlyRate,
    orders: [],
    discount: 0,
    sessionType: 'open' as const,
    plannedMinutes: undefined,
    ...extra,
  };
}

describe('session billing', () => {
  it('charges nothing inside the 5 minute grace period', () => {
    expect(finalizeSessionTotals(session(3, 100), settings).grandTotal).toBe(0);
  });

  it('treats exactly 5 minutes as still inside the grace period', () => {
    expect(finalizeSessionTotals(session(5, 100), settings).grandTotal).toBe(0);
  });

  it('applies the 15 EGP minimum once the grace period has passed', () => {
    const totals = finalizeSessionTotals(session(5.5, 100), settings);
    expect(totals.totalTimeCost).toBe(15);
    expect(totals.grandTotal).toBe(15);
  });

  it('still charges the orders during the grace period', () => {
    const totals = finalizeSessionTotals(
      session(3, 100, { orders: [{ id: 'o1', name: 'Pepsi', price: 20, quantity: 2 }] as any }),
      settings
    );
    expect(totals.totalTimeCost).toBe(0);
    expect(totals.totalOrdersCost).toBe(40);
    expect(totals.grandTotal).toBe(40);
  });

  it('charges the exact hourly rate past the minimum', () => {
    expect(finalizeSessionTotals(session(60, 100), settings).grandTotal).toBe(100);
    expect(finalizeSessionTotals(session(90, 60), settings).grandTotal).toBe(90);
  });

  it('rounds the time cost to whole pounds', () => {
    expect(finalizeSessionTotals(session(20, 55), settings).totalTimeCost).toBe(18);
  });

  it('subtracts the discount and never goes below zero', () => {
    expect(finalizeSessionTotals(session(60, 100, { discount: 10 }), settings).grandTotal).toBe(90);
    expect(finalizeSessionTotals(session(60, 100, { discount: 500 }), settings).grandTotal).toBe(0);
  });

  it('ignores a negative discount', () => {
    expect(finalizeSessionTotals(session(60, 100, { discount: -50 }), settings).grandTotal).toBe(100);
  });
});

describe('a recovered bill with cafe money and no cafe lines', () => {
  it('is recognised so the printed bill can name the cafe amount', async () => {
    const { hasUnrecordedCafe } = await import('../src/lib/calculations');
    expect(hasUnrecordedCafe({ orders: [], totalOrdersCost: 45 } as any)).toBe(true);
    expect(hasUnrecordedCafe({ orders: undefined, totalOrdersCost: 45 } as any)).toBe(true);
    expect(hasUnrecordedCafe({ orders: [], totalOrdersCost: 0 } as any)).toBe(false);
    expect(
      hasUnrecordedCafe({ orders: [{ id: 'o1', name: 'بيبسي', price: 20, quantity: 1 }], totalOrdersCost: 20 } as any)
    ).toBe(false);
  });
});
