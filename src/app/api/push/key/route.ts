import { NextResponse } from 'next/server';
import { publicKey } from '../../../../lib/pushSend';

export const dynamic = 'force-dynamic';

/** The VAPID public key is public by design; the private half never leaves the server. */
export async function GET() {
  return NextResponse.json(
    { publicKey: publicKey(), enabled: !!publicKey() },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
