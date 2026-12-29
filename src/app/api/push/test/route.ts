import { NextResponse } from 'next/server';
import { authenticateRequest } from '../../../../lib/serverAuth';
import { sendToEndpoint } from '../../../../lib/pushSend';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = authenticateRequest(req);
  if (!auth.authenticated || (auth.role !== 'admin' && auth.role !== 'it')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const endpoint = String(body?.endpoint || '');
  if (!endpoint) return NextResponse.json({ error: 'Missing endpoint' }, { status: 400 });
  const result = await sendToEndpoint(endpoint, {
    title: 'إشعار تجريبي من Clash',
    body: 'لو الإشعار ده وصل، يبقى الإشعارات شغالة على الجهاز ده.',
    url: '/admin',
    tag: 'clash-test',
  });
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
