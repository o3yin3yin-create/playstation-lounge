import { describe, it, expect } from 'vitest';
import { computeShiftTotals } from '../src/lib/calculations';
import type { Expense, GameSession, Shift } from '../src/types';

const OPENED = new Date('2026-12-27T08:00:00.000Z').getTime();
const NOW = new Date('2026-12-27T12:00:00.000Z').getTime();

const shift = { id: 'shift-1', openedAt: new Date(OPENED).toISOString(), startingCash: 200 } as Shift;

function closed(id: string, method: 'cash' | 'card' | 'vodafone_cash', total: number, minutesAfterOpen = 60): GameSession {
  return {
    id,
    deviceId: 'd1',
    deviceName: 'screen 1',
    mode: 'single',
    sessionType: 'open',
    startTime: new Date(OPENED + 10 * 60_000).toISOString(),
    endTime: new Date(OPENED + minutesAfterOpen * 60_000).toISOString(),
    hourlyRate: 50,
    orders: [],
    discount: 0,
    status: 'completed',
    paymentMethod: method,
    grandTotal: total,
  } as GameSession;
}

const sessions: GameSession[] = [
  closed('s1', 'cash', 100),
  closed('s2', 'card', 50),
  closed('s3', 'vodafone_cash', 25),
  closed('s4', 'cash', 999, -120),
  { ...closed('s5', 'cash', 500), status: 'active' } as GameSession,
];

const expenses: Expense[] = [
  { id: 'e1', title: 'Cleaning', amount: 20, paymentMethod: 'cash', date: new Date(NOW).toISOString() } as Expense,
  { id: 'e2', title: 'HDMI', amount: 10, paymentMethod: 'card', date: new Date(NOW).toISOString() } as Expense,
];

describe('cashier drawer', () => {
  const totals = computeShiftTotals(sessions, expenses, shift);

  it('keeps the three payment methods separate', () => {
    expect(totals.cashRevenue).toBe(100);
    expect(totals.cardRevenue).toBe(50);
    expect(totals.vodafoneCashRevenue).toBe(25);
    expect(totals.totalRevenue).toBe(175);
  });

  it('counts only invoices closed inside the shift', () => {
    expect(totals.invoicesCount).toBe(3);
  });

  it('splits cash expenses from the rest', () => {
    expect(totals.cashExpenses).toBe(20);
    expect(totals.otherExpenses).toBe(10);
    expect(totals.totalExpenses).toBe(30);
  });

  it('computes the expected cash in the drawer', () => {
    expect(totals.expectedCash).toBe(280);
  });
});
