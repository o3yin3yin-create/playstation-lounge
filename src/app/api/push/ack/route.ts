import { NextResponse } from 'next/server';
import { logEvent } from '../../../../lib/pushStore';

export const dynamic = 'force-dynamic';

/**
 * The service worker calls this the moment a push arrives, even with every tab
 * closed. It is what makes delivery provable from the server side.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  await logEvent('sw-received', typeof body?.sessionId === 'string' ? body.sessionId : null, String(body?.tag || ''));
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
