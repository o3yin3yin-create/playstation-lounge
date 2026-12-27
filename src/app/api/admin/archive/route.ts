import { NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabaseClient';
import { authenticateRequest } from '../../../../lib/serverAuth';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

/**
 * Admin-only read access to the archived months kept in `lounge_archives`.
 *   GET /api/admin/archive            -> { months: ["2026-09", ...] }
 *   GET /api/admin/archive?month=...  -> { month, sessions, expenses }
 */
export async function GET(req: Request) {
  const auth = authenticateRequest(req);
  if (!auth.authenticated || (auth.role !== 'admin' && auth.role !== 'it')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const url = new URL(req.url);
  const month = url.searchParams.get('month');

  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503, headers: NO_STORE_HEADERS });
  }

  if (!month) {
    const { data, error } = await supabase
      .from('lounge_archives')
      .select('month');
    if (error) {
      console.error('[API /api/admin/archive] list failed:', error.message);
      return NextResponse.json({ error: error.message }, { status: 503, headers: NO_STORE_HEADERS });
    }
    const months = (data || []).map((row: any) => row.month).sort().reverse();
    return NextResponse.json({ months }, { headers: NO_STORE_HEADERS });
  }

  if (!/^\d{4}-\d{2}$/.test(month) && month !== 'legacy') {
    return NextResponse.json({ error: 'month must look like 2026-09' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  // PostgREST filters on the `month` column behave inconsistently here, so the
  // (small) archive table is read whole and matched in code.
  const { data: rows, error } = await supabase
    .from('lounge_archives')
    .select('month, data');

  if (error) {
    console.error('[API /api/admin/archive] read failed:', error.message);
    return NextResponse.json({ error: error.message }, { status: 503, headers: NO_STORE_HEADERS });
  }
  const row = Array.isArray(rows)
    ? rows.find((r: any) => String(r.month).trim() === month) || null
    : null;
  if (!row?.data) {
    return NextResponse.json({ error: 'No archive for that month' }, { status: 404, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    { month, sessions: row.data.sessions || [], expenses: row.data.expenses || [] },
    { headers: NO_STORE_HEADERS }
  );
}
