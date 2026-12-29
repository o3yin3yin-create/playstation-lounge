import { getSupabase } from './supabaseClient';

/**
 * Server-side storage for web push.
 *
 * Subscriptions and alarms live in their own tables, never inside the lounge
 * state document: a push must not bump the state version or take part in the
 * stale-client gate, and the alarm list must survive a state reset.
 */

export interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  label?: string | null;
  failures?: number | null;
}

export interface AlarmRow {
  session_id: string;
  device_name: string | null;
  fire_at: string;
  status: 'pending' | 'sent' | 'canceled';
  sent_at: string | null;
  reminded_at: string | null;
}

export function pushDb() {
  const sb = getSupabase();
  if (!sb) throw new Error('SUPABASE_NOT_CONFIGURED');
  return sb;
}

export async function saveSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  label?: string;
  userAgent?: string;
}) {
  const sb = pushDb();
  const { error } = await sb.from('lounge_push_subs').upsert(
    {
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      label: input.label || null,
      user_agent: input.userAgent || null,
      last_seen_at: new Date().toISOString(),
      failures: 0,
    },
    { onConflict: 'endpoint' }
  );
  if (error) throw new Error(error.message);
}

export async function removeSubscription(endpoint: string) {
  const sb = pushDb();
  const { error } = await sb.from('lounge_push_subs').delete().eq('endpoint', endpoint);
  if (error) throw new Error(error.message);
}

export async function listSubscriptions(): Promise<PushSubscriptionRow[]> {
  const sb = pushDb();
  const { data, error } = await sb
    .from('lounge_push_subs')
    .select('id,endpoint,p256dh,auth,label,failures');
  if (error) throw new Error(error.message);
  return (data || []) as PushSubscriptionRow[];
}

export async function countSubscriptions(): Promise<number> {
  const sb = pushDb();
  const { count, error } = await sb
    .from('lounge_push_subs')
    .select('id', { count: 'exact', head: true });
  if (error) throw new Error(error.message);
  return count || 0;
}

export async function dropSubscriptionById(id: string) {
  const sb = pushDb();
  await sb.from('lounge_push_subs').delete().eq('id', id);
}

export async function bumpFailure(id: string, failures: number) {
  const sb = pushDb();
  await sb.from('lounge_push_subs').update({ failures }).eq('id', id);
}

export async function listAlarms(): Promise<AlarmRow[]> {
  const sb = pushDb();
  const { data, error } = await sb
    .from('lounge_alarms')
    .select('session_id,device_name,fire_at,status,sent_at,reminded_at');
  if (error) throw new Error(error.message);
  return (data || []) as AlarmRow[];
}

export async function upsertAlarm(row: {
  session_id: string;
  device_name: string | null;
  fire_at: string;
  status: 'pending' | 'sent' | 'canceled';
  sent_at?: string | null;
  reminded_at?: string | null;
}) {
  const sb = pushDb();
  const { error } = await sb
    .from('lounge_alarms')
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'session_id' });
  if (error) throw new Error(error.message);
}

export async function updateAlarm(sessionId: string, patch: Record<string, unknown>) {
  const sb = pushDb();
  const { error } = await sb
    .from('lounge_alarms')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('session_id', sessionId);
  if (error) throw new Error(error.message);
}

/** One row per push the service worker actually received, so delivery is provable. */
export async function logEvent(kind: string, sessionId: string | null, detail: string) {
  try {
    const sb = pushDb();
    await sb.from('lounge_push_log').insert({ kind, session_id: sessionId, detail });
  } catch {
    /* logging must never break a send */
  }
}
