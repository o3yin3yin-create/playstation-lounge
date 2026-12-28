import { describe, it, expect } from 'vitest';
import { buildResetState, dropCollectionWipes, isStaleClientEpoch, mergePatch } from '../src/lib/serverStore';
import type { LoungeServerState } from '../src/lib/serverStore';
import { defaultLoungeSettings } from '../src/lib/calculations';

const auth = { adminPassword: 'admin-hash', itPassword: 'it-hash' };

function baseState(): LoungeServerState {
  return {
    devices: [
      { id: 'dev-1', name: 'Screen 1', status: 'busy', hourlyRateSingle: 30, hourlyRateMulti: 40, gameIds: [] } as any,
      { id: 'dev-2', name: 'Screen 2', status: 'available', hourlyRateSingle: 30, hourlyRateMulti: 40, gameIds: [] } as any,
    ],
    games: [{ id: 'game-1', name: 'FIFA', genre: 'sports' } as any],
    menuItems: [{ id: 'menu-1', name: 'بيبسي', price: 20, category: 'drinks' } as any],
    sessions: [{ id: 'sess-1', deviceId: 'dev-1', status: 'completed', startTime: '2026-12-28T10:00:00.000Z', grandTotal: 133 } as any],
    expenses: [{ id: 'exp-1', title: 'اندومي', amount: 215, category: 'supplies', date: '2026-12-27T19:13:13.249Z' } as any],
    customers: [{ id: 'cust-1', name: 'Ali', phone: '0100', points: 50, totalHours: 5, totalSpent: 133 } as any],
    maintenance: [{ id: 'mnt-1', deviceId: 'dev-2', issue: 'hdmi', status: 'pending' } as any],
    tournaments: [{ id: 'tour-1', title: 'FIFA Cup' } as any],
    currentShift: { id: 'shift-1', status: 'open', openedAt: '2026-12-28T08:00:00.000Z', cashierName: 'Admin', startingCash: 500 } as any,
    settings: { ...defaultLoungeSettings, gracePeriodMinutes: 7 },
    auth,
    version: 42,
    resetEpoch: 3,
    resetAt: '2026-12-20T10:00:00.000Z',
  };
}

describe('operational reset', () => {
  const before = baseState();
  const after = buildResetState(before, 'operational');

  it('clears every operational record', () => {
    expect(after.sessions).toEqual([]);
    expect(after.expenses).toEqual([]);
    expect(after.customers).toEqual([]);
    expect(after.maintenance).toEqual([]);
    expect(after.tournaments).toEqual([]);
  });

  it('closes the shift', () => {
    expect(after.currentShift.status).toBe('closed');
    expect(after.currentShift.actualClosingCash).toBeUndefined();
  });

  it('frees every console', () => {
    expect(after.devices.map((d) => d.status)).toEqual(['available', 'available']);
    expect(after.devices.map((d) => d.id)).toEqual(['dev-1', 'dev-2']);
  });

  it('keeps the shop setup: devices, games, menu, prices, settings and logins', () => {
    expect(after.games).toEqual(before.games);
    expect(after.menuItems).toEqual(before.menuItems);
    expect(after.devices[0].hourlyRateSingle).toBe(30);
    expect(after.settings.gracePeriodMinutes).toBe(7);
    expect(after.auth).toEqual(before.auth);
  });

  it('bumps the version and the reset epoch', () => {
    expect(after.version).toBe(43);
    expect(after.resetEpoch).toBe(4);
    expect(after.resetAt).toBeTruthy();
  });

  it('does not touch the state it was given', () => {
    expect(before.sessions).toHaveLength(1);
  });
});

describe('full reset', () => {
  const before = baseState();
  const after = buildResetState(before, 'full');

  it('clears the operational records too', () => {
    expect(after.sessions).toEqual([]);
    expect(after.expenses).toEqual([]);
    expect(after.customers).toEqual([]);
  });

  it('puts the setup back to the shipped defaults but keeps the logins', () => {
    expect(after.auth).toEqual(before.auth);
    expect(after.menuItems).not.toEqual(before.menuItems);
    expect(after.settings).toEqual(defaultLoungeSettings);
  });
});

describe('reset epoch guard', () => {
  it('refuses a browser that is behind the server', () => {
    expect(isStaleClientEpoch(0, 1)).toBe(true);
    expect(isStaleClientEpoch(3, 4)).toBe(true);
  });

  it('accepts a browser that is up to date', () => {
    expect(isStaleClientEpoch(4, 4)).toBe(false);
    expect(isStaleClientEpoch(5, 4)).toBe(false);
    expect(isStaleClientEpoch(undefined, 0)).toBe(false);
  });

  it('treats a browser that never saw an epoch as behind after a reset', () => {
    expect(isStaleClientEpoch(undefined, 1)).toBe(true);
  });

  it('does not bring deleted rows back through a patch', () => {
    const wiped = buildResetState(baseState(), 'operational');
    // A stale tab still sending yesterday's session is a separate guard (the
    // epoch); a legitimate patch still merges onto the wiped state.
    const merged = mergePatch(wiped, {
      expenses: [{ id: 'exp-2', title: 'شاي', amount: 10, category: 'supplies', date: '2026-12-28T20:00:00.000Z' } as any],
    });
    expect(merged.expenses.map((e) => e.id)).toEqual(['exp-2']);
    expect(merged.sessions).toEqual([]);
    expect(merged.resetEpoch).toBe(wiped.resetEpoch);
  });
});

describe('collection wipe guard', () => {
  it('refuses a patch that empties the menu, consoles or games', () => {
    const base = baseState();
    const wiped = { ...base, menuItems: [], devices: [], games: [] } as LoungeServerState;
    const blocked = dropCollectionWipes(base, wiped);
    expect(blocked.sort()).toEqual(['devices', 'games', 'menuItems']);
    expect(wiped.menuItems).toEqual(base.menuItems);
    expect(wiped.devices).toEqual(base.devices);
    expect(wiped.games).toEqual(base.games);
  });

  it('still lets an ordinary edit through', () => {
    const base = baseState();
    base.menuItems = [
      { id: 'menu-1', name: 'بيبسي', price: 20, category: 'drinks' } as any,
      { id: 'menu-2', name: 'شاي', price: 10, category: 'hot' } as any,
    ];
    const edited = { ...base, menuItems: base.menuItems.slice(1) } as LoungeServerState;
    expect(dropCollectionWipes(base, edited)).toEqual([]);
    expect(edited.menuItems.map((m) => m.id)).toEqual(['menu-2']);
  });

  it('lets the reset empty everything, because the reset does not use a patch', () => {
    const wiped = buildResetState(baseState(), 'full');
    expect(wiped.sessions).toEqual([]);
    expect(wiped.expenses).toEqual([]);
  });
});
