import { describe, it, expect } from 'vitest';
import { diffAuditEntries } from '../src/lib/serverStore';
import type { LoungeServerState } from '../src/lib/serverStore';

function state(over: Partial<LoungeServerState> = {}): LoungeServerState {
  return {
    devices: [],
    games: [],
    menuItems: [],
    sessions: [],
    expenses: [{ id: 'exp-1', title: 'اندومي', amount: 25, category: 'snack', date: '2026-12-28T10:00:00.000Z' } as any],
    customers: [],
    maintenance: [],
    tournaments: [],
    currentShift: { id: 'shift-1' } as any,
    settings: { gracePeriodMinutes: 5, minimumCharge: 10 },
    auth: { adminPassword: '', itPassword: '' },
    version: 1,
    ...over,
  } as unknown as LoungeServerState;
}

describe('audit log diff', () => {
  it('records a deleted expense with its amount', () => {
    const after = state({ expenses: [] });
    const rows = diffAuditEntries(state(), after);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'delete', entity: 'expense', entityId: 'exp-1', amount: 25 });
  });

  it('records a created expense', () => {
    const after = state({
      expenses: [
        { id: 'exp-1', title: 'اندومي', amount: 25, category: 'snack', date: '2026-12-28T10:00:00.000Z' } as any,
        { id: 'exp-2', title: 'كهربا', amount: 300, category: 'electricity', date: '2026-12-28T11:00:00.000Z' } as any,
      ],
    });
    const rows = diffAuditEntries(state(), after);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'create', entity: 'expense', entityId: 'exp-2', amount: 300 });
  });

  it('records a deleted closed invoice and ignores open sessions', () => {
    const before = state({
      sessions: [
        { id: 'sess-1', deviceId: 'd1', deviceName: 'جهاز 1', status: 'completed', grandTotal: 120 } as any,
        { id: 'sess-2', deviceId: 'd2', deviceName: 'جهاز 2', status: 'active' } as any,
      ],
    });
    const after = state({
      sessions: [{ id: 'sess-2', deviceId: 'd2', deviceName: 'جهاز 2', status: 'active' } as any],
    });
    const rows = diffAuditEntries(before, after);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'delete', entity: 'invoice', entityId: 'sess-1', amount: 120 });
  });

  it('records nothing when a write touches no money record', () => {
    expect(diffAuditEntries(state(), state())).toEqual([]);
  });
});
