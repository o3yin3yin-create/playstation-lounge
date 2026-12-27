import { describe, it, expect } from 'vitest';
import { mergePatch } from '../src/lib/serverStore';
import type { LoungeServerState } from '../src/lib/serverStore';

function base(): LoungeServerState {
  return {
    devices: [
      { id: 'd1', name: 'screen 1', notes: '55 inch', status: 'available' },
      { id: 'd2', name: 'screen 2', notes: '70 inch', status: 'available' },
    ],
    games: [],
    menuItems: [],
    sessions: [],
    expenses: [],
    customers: [],
    maintenance: [],
    tournaments: [],
    currentShift: { id: 'shift-1', startingCash: 100 },
    settings: { gracePeriodMinutes: 5, minimumCharge: 15 },
    auth: { adminPassword: '', itPassword: '' },
    version: 1,
  } as unknown as LoungeServerState;
}

describe('patch merge', () => {
  it('merges two different settings fields written by two devices', () => {
    const afterA = mergePatch(base(), { settings: { gracePeriodMinutes: 7 } });
    const afterB = mergePatch(afterA, { settings: { minimumCharge: 20 } });
    expect(afterB.settings.gracePeriodMinutes).toBe(7);
    expect(afterB.settings.minimumCharge).toBe(20);
  });

  it('merges two different devices without touching the rest', () => {
    const afterA = mergePatch(base(), { devices: [{ id: 'd1', name: 'screen 1', notes: 'A-edited' } as any] });
    const afterB = mergePatch(afterA, { devices: [{ id: 'd2', name: 'screen 2', notes: 'B-edited' } as any] });
    expect(afterB.devices.find((d) => d.id === 'd1')?.notes).toBe('A-edited');
    expect(afterB.devices.find((d) => d.id === 'd2')?.notes).toBe('B-edited');
    expect(afterB.devices).toHaveLength(2);
  });

  it('removes only the ids listed in deleted', () => {
    // Absence from a patch is not a deletion: a patch carrying d1 must leave d2
    // alone, and only an explicit deleted id removes it.
    const partial = mergePatch(base(), { devices: [{ id: 'd1', name: 'screen 1', notes: 'edited' } as any] });
    expect(partial.devices.map((d) => d.id)).toEqual(['d1', 'd2']);

    const afterDelete = mergePatch(base(), { deleted: { devices: ['d2'] } });
    expect(afterDelete.devices.map((d) => d.id)).toEqual(['d1']);
  });

  it('keeps a deleted item deleted while later patches do not re-add it', () => {
    const afterDelete = mergePatch(base(), { deleted: { devices: ['d2'] } });
    const laterSettings = mergePatch(afterDelete, { settings: { minimumCharge: 20 } });
    expect(laterSettings.devices.map((d) => d.id)).toEqual(['d1']);
  });

  it('lets an explicit deletion win inside a single patch', () => {
    const merged = mergePatch(base(), {
      devices: [{ id: 'd2', name: 'screen 2', notes: 'edited then removed' } as any],
      deleted: { devices: ['d2'] },
    });
    expect(merged.devices.map((d) => d.id)).toEqual(['d1']);
  });

  it('shows why a stale base loses a concurrent change', () => {
    const staleResult = mergePatch(base(), { settings: { minimumCharge: 20 } });
    expect(staleResult.settings.gracePeriodMinutes).toBe(5);
  });
});
