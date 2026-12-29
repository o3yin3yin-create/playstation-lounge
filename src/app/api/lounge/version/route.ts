import { NextResponse } from 'next/server';
import { centralStore } from '../../../../lib/serverStore';
import { authenticateRequest } from '../../../../lib/serverAuth';

export const dynamic = 'force-dynamic';

/**
 * The cheap question an open tab asks: "has anything changed?"
 *
 * The answer is a counter, not the shop. A tab downloads the full state only
 * when this number moves, which is what keeps a five-device day inside the free
 * plan's function allowance.
 */
export async function GET(req: Request) {
  const auth = authenticateRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const info = await centralStore.getVersion();
    return NextResponse.json(info, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch (error) {
    return NextResponse.json({ error: String((error as Error).message) }, { status: 500 });
  }
}
