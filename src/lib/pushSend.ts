/**
 * Web push sender. Server-only.
 *
 * The VAPID keys come from the environment; nothing here holds a credential.
 */
import { dropSubscriptionById, listSubscriptions, logEvent } from './pushStore';

type WebPush = {
  setVapidDetails: (subject: string, publicKey: string, privateKey: string) => void;
  sendNotification: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options?: { TTL?: number; urgency?: string }
  ) => Promise<{ statusCode?: number }>;
};

// eslint-disable-next-line @typescript-eslint/no-var-requires
const webpush = require('web-push') as WebPush;

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  sessionId?: string;
}

export function publicKey(): string {
  return (process.env.VAPID_PUBLIC_KEY || '').trim();
}

function configured(): boolean {
  const pub = publicKey();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (!pub || !priv) return false;
  webpush.setVapidDetails(
    (process.env.VAPID_SUBJECT || 'https://playstation-lounge-ten.vercel.app').trim(),
    pub,
    priv
  );
  return true;
}

export async function sendToAll(payload: PushPayload): Promise<{ sent: number; removed: number; total: number; skipped: boolean }> {
  if (!configured()) {
    await logEvent('push-skipped', payload.sessionId || null, 'VAPID keys are not set');
    return { sent: 0, removed: 0, total: 0, skipped: true };
  }
  const subs = await listSubscriptions();
  let sent = 0;
  let removed = 0;
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        { TTL: 600, urgency: 'high' }
      );
      sent += 1;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await dropSubscriptionById(sub.id);
        removed += 1;
      } else {
        await logEvent('push-failed', payload.sessionId || null, String(status || (err as Error).message));
      }
    }
  }
  await logEvent('push-sent', payload.sessionId || null, `to=${sent} pruned=${removed} title=${payload.title}`);
  return { sent, removed, total: subs.length, skipped: false };
}

export type TestFailure =
  | 'vapid-missing'
  | 'not-subscribed'
  | 'expired'
  | 'send-failed';

/**
 * One push to one device, with the reason kept.
 *
 * Every failure used to leave the phone with a generic "try turning it off and
 * on", and two of them left no trace on the server at all. Each one now says
 * what happened and lands in the push log, so a device that cannot receive can
 * be diagnosed instead of guessed at.
 */
export async function sendToEndpoint(
  endpoint: string,
  payload: PushPayload
): Promise<{ ok: boolean; status?: number; reason?: TestFailure }> {
  if (!configured()) {
    await logEvent('push-test-failed', payload.sessionId || null, 'reason=vapid-missing');
    return { ok: false, reason: 'vapid-missing' as const };
  }
  const subs = await listSubscriptions();
  const sub = subs.find((s) => s.endpoint === endpoint);
  if (!sub) {
    await logEvent(
      'push-test-failed',
      payload.sessionId || null,
      `reason=not-subscribed endpoint=${endpoint.slice(0, 40)}`
    );
    return { ok: false, reason: 'not-subscribed' as const };
  }
  try {
    const res = await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 600, urgency: 'high' }
    );
    await logEvent('push-test', payload.sessionId || null, `status=${res?.statusCode || 201}`);
    return { ok: true, status: res?.statusCode || 201 };
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    const expired = status === 404 || status === 410;
    if (expired) await dropSubscriptionById(sub.id);
    await logEvent(
      'push-test-failed',
      payload.sessionId || null,
      `reason=${expired ? 'expired' : 'send-failed'} status=${status || '-'} ${String((err as Error).message || '')}`.slice(0, 200)
    );
    return { ok: false, reason: expired ? ('expired' as const) : ('send-failed' as const), status };
  }
}
