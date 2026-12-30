import { describe, it, expect } from 'vitest';
import { mergePatch, protectBookedInvoices } from '../src/lib/serverStore';
import type { LoungeServerState } from '../src/lib/serverStore';

const settings = { gracePeriodMinutes: 5, minimumCharge: 15 };

/** A bill the cashier closed: 60 minutes of جهاز 3 at 20/h plus two coffees. */
function closedSession(overrides: any = {}) {
  return {
    id: 'sess-1',
    mode: 'single',
    status: 'completed',
    startTime: '2026-12-29T19:04:43.998Z',
    endTime: '2026-12-29T20:05:11.507Z',
    deviceId: 'dev-1',
    deviceName: 'جهاز 3',
    hourlyRate: 20,
    sessionType: 'fixed',
    plannedMinutes: 60,
    totalTimeMinutes: 60.458333333333336,
    discount: 0,
    orders: [{ id: 'ord-1', name: 'قهوه تركي', price: 20, quantity: 2 }],
    customerName: 'مصطفي',
    customerPhone: '01000000000',
    paymentMethod: 'cash',
    totalTimeCost: 20,
    totalOrdersCost: 40,
    grandTotal: 60,
    paidInAdvance: 0,
    ...overrides,
  } as any;
}

/** The copy a guest read of the shop carries: same times, no money. */
function scrubbed(session: any) {
  return {
    ...session,
    orders: [],
    discount: 0,
    customerName: undefined,
    customerPhone: undefined,
    totalTimeCost: undefined,
    totalOrdersCost: undefined,
    grandTotal: undefined,
    paymentMethod: undefined,
  };
}

function state(sessions: any[]): LoungeServerState {
  return {
    devices: [{ id: 'dev-1', name: 'جهاز 3', notes: '', status: 'busy' }],
    games: [],
    menuItems: [],
    sessions,
    expenses: [],
    customers: [],
    maintenance: [],
    tournaments: [],
    currentShift: { id: 'shift-1', startingCash: 0 },
    settings,
    auth: { adminPassword: '', itPassword: '' },
    version: 10,
  } as unknown as LoungeServerState;
}

describe('a closed invoice is never rewritten by a patch', () => {
  it('keeps the server figures when a guest copy comes back without money', () => {
    const base = state([closedSession()]);
    const merged = mergePatch(base, { sessions: [scrubbed(closedSession())] } as any);

    // The merge on its own is what used to erase the day's invoices.
    expect(merged.sessions[0].grandTotal).toBeUndefined();

    protectBookedInvoices(base, merged, settings);

    expect(merged.sessions[0].grandTotal).toBe(60);
    expect(merged.sessions[0].totalTimeCost).toBe(20);
    expect(merged.sessions[0].totalOrdersCost).toBe(40);
    expect(merged.sessions[0].paymentMethod).toBe('cash');
    expect(merged.sessions[0].customerName).toBe('مصطفي');
    expect(merged.sessions[0].orders).toHaveLength(1);
    expect(merged.sessions[0].endTime).toBe('2026-12-29T20:05:11.507Z');
  });

  it('keeps a recorded figure even when the payload claims a different one', () => {
    const base = state([closedSession()]);
    const merged = mergePatch(base, { sessions: [closedSession({ grandTotal: 5, totalOrdersCost: 0 })] } as any);

    protectBookedInvoices(base, merged, settings);

    expect(merged.sessions[0].grandTotal).toBe(60);
    expect(merged.sessions[0].totalOrdersCost).toBe(40);
  });

  it('prices a session this write closes on the server, not on the payload', () => {
    const base = state([]);
    const merged = mergePatch(base, {
      sessions: [closedSession({ grandTotal: 999, totalTimeCost: undefined, totalOrdersCost: undefined })],
    } as any);

    protectBookedInvoices(base, merged, settings);

    expect(merged.sessions[0].grandTotal).toBe(60);
    expect(merged.sessions[0].totalTimeCost).toBe(20);
    expect(merged.sessions[0].totalOrdersCost).toBe(40);
  });

  it('leaves an active session alone, deposit included', () => {
    const base = state([]);
    const active = closedSession({
      status: 'active',
      endTime: undefined,
      grandTotal: undefined,
      totalTimeCost: undefined,
      totalOrdersCost: undefined,
      paidInAdvance: 20,
    });
    const merged = mergePatch(base, { sessions: [active] } as any);

    protectBookedInvoices(base, merged, settings);

    expect(merged.sessions[0].status).toBe('active');
    expect(merged.sessions[0].paidInAdvance).toBe(20);
    expect(merged.sessions[0].grandTotal).toBeUndefined();
  });

  it('keeps a deleted invoice deleted', () => {
    const base = state([closedSession()]);
    const merged = mergePatch(base, { deleted: { sessions: ['sess-1'] } } as any);

    protectBookedInvoices(base, merged, settings);

    expect(merged.sessions).toHaveLength(0);
  });
});

describe('what a customer screen is allowed to see', () => {
  it('sends no closed bill and no money, only what is running', async () => {
    const { scrubForGuest } = await import('../src/lib/serverStore');
    const active = closedSession({
      id: 'sess-active',
      status: 'active',
      endTime: undefined,
      grandTotal: undefined,
      totalTimeCost: undefined,
      totalOrdersCost: undefined,
      paidInAdvance: 20,
    });
    const base = state([closedSession(), active]);
    base.expenses = [{ id: 'exp-1', title: 'إيجار', amount: 5000, date: '2026-12-29', category: 'rent' }] as any;
    base.customers = [{ id: 'c1', name: 'مصطفي', phone: '01000000000', points: 10 }] as any;

    const guest = scrubForGuest(base);

    expect(guest.sessions).toHaveLength(1);
    const [running] = guest.sessions;
    expect(running.id).toBe('sess-active');
    expect(running.status).toBe('active');
    expect(running.grandTotal).toBeUndefined();
    expect(running.totalTimeCost).toBeUndefined();
    expect(running.hourlyRate).toBe(0);
    expect(running.orders).toEqual([]);
    expect(running.customerName).toBeUndefined();
    expect(running.customerPhone).toBeUndefined();
    expect(guest.expenses).toEqual([]);
    expect(guest.customers).toEqual([]);
    expect(guest.auth).toEqual({ adminPassword: '', itPassword: '' });
  });
});
