import { NextResponse } from 'next/server';
import { authenticateRequest } from '../../../../lib/serverAuth';
import { countSubscriptions, removeSubscription, saveSubscription } from '../../../../lib/pushStore';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** Staff only: a push subscription belongs to the shop, not to a visitor. */
function staff(req: Request) {
  const auth = authenticateRequest(req);
  return auth.authenticated && (auth.role === 'admin' || auth.role === 'it');
}

export async function POST(req: Request) {
  if (!staff(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  try {
    const body = await req.json();
    const sub = body?.subscription || body;
    const endpoint = String(sub?.endpoint || '');
    const p256dh = String(sub?.keys?.p256dh || '');
    const auth = String(sub?.keys?.auth || '');
    if (!endpoint.startsWith('https://') || !p256dh || !auth) {
      return NextResponse.json({ error: 'Invalid subscription' }, { status: 400, headers: NO_STORE });
    }
    await saveSubscription({
      endpoint,
      p256dh,
      auth,
      label: typeof body?.label === 'string' ? body.label.slice(0, 80) : undefined,
      userAgent: req.headers.get('user-agent') || undefined,
    });
    const total = await countSubscriptions();
    return NextResponse.json({ ok: true, total }, { headers: NO_STORE });
  } catch (err) {
    return NextResponse.json({ error: String((err as Error).message) }, { status: 500, headers: NO_STORE });
  }
}

export async function DELETE(req: Request) {
  if (!staff(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  try {
    const body = await req.json().catch(() => ({}));
    const endpoint = String(body?.endpoint || '');
    if (endpoint) await removeSubscription(endpoint);
    const total = await countSubscriptions();
    return NextResponse.json({ ok: true, total }, { headers: NO_STORE });
  } catch (err) {
    return NextResponse.json({ error: String((err as Error).message) }, { status: 500, headers: NO_STORE });
  }
}
