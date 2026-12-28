import { NextResponse } from 'next/server';
import { centralStore } from '../../../../lib/serverStore';
import { authenticateRequest } from '../../../../lib/serverAuth';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

/**
 * The audit log, read-only.
 *
 * There is deliberately no POST, PUT, PATCH or DELETE here: rows are appended by
 * the server when a write lands, and the table itself refuses any change or
 * removal, so nothing in this app can rewrite history.
 */
export async function GET(req: Request) {
  const auth = authenticateRequest(req);
  if (!auth.authenticated || (auth.role !== 'admin' && auth.role !== 'it')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const url = new URL(req.url);
  const requested = Number(url.searchParams.get('limit') || '200');
  const limit = Number.isFinite(requested) ? Math.min(Math.max(Math.floor(requested), 1), 500) : 200;

  const entries = await centralStore.listAudit(limit);
  return NextResponse.json({ entries }, { headers: NO_STORE_HEADERS });
}
