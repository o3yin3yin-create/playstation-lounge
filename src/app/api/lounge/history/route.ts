import { NextResponse } from 'next/server';
import { centralStore } from '../../../../lib/serverStore';
import { authenticateRequest } from '../../../../lib/serverAuth';

export const dynamic = 'force-dynamic';

const HISTORY_DAYS = 30;

/**
 * The archive behind the 30-day window the app carries.
 *
 * `?summary=1` returns only the totals of the older rows, so the finance page can
 * keep showing the shop's real revenue without downloading the rows; the full
 * answer is asked for only when someone opens the older invoices.
 */
export async function GET(req: Request) {
  const auth = authenticateRequest(req);
  if (!auth.authenticated || (auth.role !== 'admin' && auth.role !== 'it')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const state = await centralStore.getFreshState('it');
  const cutoff = Date.now() - HISTORY_DAYS * 86_400_000;
  const older = (iso?: string) => {
    const t = iso ? new Date(iso).getTime() : NaN;
    return Number.isFinite(t) && t < cutoff;
  };

  const sessions = state.sessions.filter((s) => s.status !== 'active' && older(s.startTime));
  const expenses = state.expenses.filter((e) => older(e.date));

  const totals = {
    sessions: {
      count: sessions.length,
      timeRevenue: sessions.reduce((a, s) => a + (s.totalTimeCost || 0), 0),
      cafeRevenue: sessions.reduce((a, s) => a + (s.totalOrdersCost || 0), 0),
      discounts: sessions.reduce((a, s) => a + (s.discount || 0), 0),
    },
    expenses: {
      count: expenses.length,
      amount: expenses.reduce((a, e) => a + (Math.max(0, e.amount) || 0), 0),
    },
  };

  const summaryOnly = new URL(req.url).searchParams.get('summary') === '1';
  return NextResponse.json(
    summaryOnly ? { totals, days: HISTORY_DAYS } : { totals, days: HISTORY_DAYS, sessions, expenses },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
