import fs from 'fs';
import { describe, it, expect } from 'vitest';
import { computeShiftTotals } from '../src/lib/calculations';

/**
 * A restore, rehearsed on real data.
 *
 * Point RESTORE_FIXTURE at a backup file (or at the state lifted out of it) and
 * this runs the app's own books over it. The numbers below were computed
 * independently in SQL from the restored row, so a match means the restored
 * document and the live one produce the same invoices and the same drawer.
 */
const fixture = process.env.RESTORE_FIXTURE || '/tmp/restored-state.json';
const state = fs.existsSync(fixture) ? JSON.parse(fs.readFileSync(fixture, 'utf-8')) : null;

describe.skipIf(!state)('a restored backup, run through the app’s own books', () => {
  const sessions = state?.sessions || [];
  const completed = sessions.filter((s: any) => s.status === 'completed');
  const sum = (rows: any[], key: string) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

  it('holds every invoice the live shop has', () => {
    expect(completed).toHaveLength(67);
    expect(sum(completed, 'grandTotal')).toBe(1833);
    expect(sum(completed, 'totalTimeCost')).toBe(1328);
    expect(sum(completed, 'totalOrdersCost')).toBe(505);
    expect(sum(completed, 'paidInAdvance')).toBe(472);
  });

  it('recomputes the open shift the way the app does', () => {
    const totals = computeShiftTotals(sessions, state.expenses, state.currentShift);
    expect(totals.invoicesCount).toBe(25);
    expect(totals.totalRevenue).toBe(531);
    expect(totals.cashRevenue).toBe(531);
    expect(totals.expectedCash).toBe((state.currentShift.startingCash || 0) + 531);
  });

  it('carries the shop’s setup, not only its money', () => {
    expect(state.devices).toHaveLength(5);
    expect(state.menuItems).toHaveLength(41);
    expect(state.games).toHaveLength(12);
    expect(state.currentShift.status).toBe('open');
    expect(state.currentShift.cashierName).toBe('ياسين');
    expect(Array.isArray(state.expenses)).toBe(true);
    expect(Array.isArray(state.customers)).toBe(true);
  });
});
