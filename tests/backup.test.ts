import { describe, it, expect } from 'vitest';
import { cairoDay, expiredBackups, summarize } from '../src/lib/backup';

describe('the nightly snapshot', () => {
  it('counts what a reader needs without opening the state', () => {
    const state = {
      sessions: [
        { id: 'a', status: 'completed' },
        { id: 'b', status: 'completed' },
        { id: 'c', status: 'active' },
      ],
      expenses: [{ id: 'e1' }],
      customers: [{ id: 'c1' }, { id: 'c2' }],
      devices: [{ id: 'd1' }],
      menuItems: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }],
      games: [],
      tournaments: [],
      currentShift: { status: 'open', openedAt: '2026-12-30T10:24:00.000Z' },
    };
    expect(summarize(state)).toEqual({
      sessions: 3,
      invoices: 2,
      expenses: 1,
      customers: 2,
      devices: 1,
      menuItems: 3,
      games: 0,
      tournaments: 0,
      shiftStatus: 'open',
      shiftOpenedAt: '2026-12-30T10:24:00.000Z',
    });
  });

  it('names the day in Cairo, not in UTC', () => {
    // 22:30 UTC on 29 December is already the 30th in Cairo.
    expect(cairoDay(new Date('2026-12-29T22:30:00Z'))).toBe('2026-12-30');
    expect(cairoDay(new Date('2026-12-29T20:00:00Z'))).toBe('2026-12-29');
  });

  it('keeps thirty days and drops the rest', () => {
    const names = ['2026-12-30.json', '2026-12-01.json', '2026-11-30.json', 'notes.txt', '2026-11-01.json'];
    expect(expiredBackups(names, '2026-12-30')).toEqual(['2026-11-30.json', '2026-11-01.json']);
    expect(expiredBackups(['2026-12-01.json'], '2026-12-30')).toEqual([]);
    expect(
      expiredBackups(['pre-restore-2026-11-20T10-00-00-000Z.json', 'pre-restore-2026-12-29T10-00-00-000Z.json'], '2026-12-30')
    ).toEqual(['pre-restore-2026-11-20T10-00-00-000Z.json']);
  });
});
