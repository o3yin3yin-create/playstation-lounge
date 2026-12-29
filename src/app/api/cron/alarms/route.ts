import { NextResponse } from 'next/server';
import { centralStore } from '../../../../lib/serverStore';
import { listAlarms, logEvent, updateAlarm, upsertAlarm } from '../../../../lib/pushStore';
import { sendToAll } from '../../../../lib/pushSend';

export const dynamic = 'force-dynamic';

/** Minutes after the time-up push before a second, more insistent one. */
const REMIND_AFTER_MINUTES = 5;

function authorized(req: Request) {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) return false;
  const header = req.headers.get('x-cron-secret') || '';
  const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  return header === secret || bearer === secret;
}

/**
 * The alarm tick. Runs from the database every minute (pg_cron -> pg_net), not
 * from a browser, so a session's time-up push is sent even when every tab and
 * every phone is closed.
 *
 * It is self-healing: each tick rebuilds the alarm list from the current server
 * state, so an extension moves the alarm and a close cancels it without anyone
 * having to tell the server.
 */
export async function GET(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // A probe sends one push right now without touching the alarm list. It is how
  // the shop's phones get proven end to end, and it is secret-gated like the tick.
  const url = new URL(req.url);
  const probe = url.searchParams.get('probe');
  if (probe) {
    const result = await sendToAll({
      title: 'إشعار تجريبي من Clash',
      body: 'لو الإشعار ده وصل والتطبيق مقفول، يبقى الإشعارات شغالة.',
      url: `/?alarm=${encodeURIComponent(probe)}`,
      tag: 'clash-probe',
      sessionId: probe,
    });
    return NextResponse.json({ ok: true, probe, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const state = await centralStore.getFreshState('it');
    const now = Date.now();

    const active = (state.sessions || [])
      .filter((s) => s.status === 'active' && s.sessionType === 'fixed' && !!s.plannedMinutes)
      .map((s) => ({
        sessionId: s.id,
        deviceName: s.deviceName || 'جهاز',
        fireAt: new Date(new Date(s.startTime).getTime() + (s.plannedMinutes || 0) * 60_000).toISOString(),
      }));

    const existing = await listAlarms();
    const byId = new Map(existing.map((row) => [row.session_id, row]));
    const activeIds = new Set(active.map((a) => a.sessionId));

    // 1. Schedule or move each active session's alarm.
    for (const a of active) {
      const row = byId.get(a.sessionId);
      if (!row) {
        await upsertAlarm({ session_id: a.sessionId, device_name: a.deviceName, fire_at: a.fireAt, status: 'pending' });
        continue;
      }
      const moved = Math.abs(new Date(row.fire_at).getTime() - new Date(a.fireAt).getTime()) > 1000;
      if (moved || row.status === 'canceled') {
        await updateAlarm(a.sessionId, {
          device_name: a.deviceName,
          fire_at: a.fireAt,
          status: 'pending',
          sent_at: null,
          reminded_at: null,
        });
      } else if (row.device_name !== a.deviceName) {
        await updateAlarm(a.sessionId, { device_name: a.deviceName });
      }
    }

    // 2. A session that ended or was closed early takes its alarm with it.
    for (const row of existing) {
      if (!activeIds.has(row.session_id) && row.status !== 'canceled') {
        await updateAlarm(row.session_id, { status: 'canceled' });
      }
    }

    // 3. Send what is due.
    const fresh = await listAlarms();
    const due = fresh.filter((r) => r.status === 'pending' && new Date(r.fire_at).getTime() <= now);
    const reminders = fresh.filter(
      (r) =>
        r.status === 'sent' &&
        !r.reminded_at &&
        new Date(r.fire_at).getTime() + REMIND_AFTER_MINUTES * 60_000 <= now
    );

    const results: unknown[] = [];
    for (const alarm of due) {
      const name = alarm.device_name || 'جهاز';
      const result = await sendToAll({
        title: `خلص وقت ${name}`,
        body: 'الجلسة خلصت — افتح الحساب واقفل، أو مدّ ١٥ دقيقة.',
        url: `/?alarm=${encodeURIComponent(alarm.session_id)}`,
        tag: `clash-alarm-${alarm.session_id}`,
        sessionId: alarm.session_id,
      });
      await updateAlarm(alarm.session_id, { status: 'sent', sent_at: new Date().toISOString() });
      results.push({ sessionId: alarm.session_id, kind: 'time-up', ...result });
    }

    for (const alarm of reminders) {
      const name = alarm.device_name || 'جهاز';
      const result = await sendToAll({
        title: `لسه مفتوح: ${name}`,
        body: `فات ${REMIND_AFTER_MINUTES} دقايق على انتهاء الوقت. اقفل الحساب أو مدّ الجلسة.`,
        url: `/?alarm=${encodeURIComponent(alarm.session_id)}`,
        tag: `clash-alarm-${alarm.session_id}-2`,
        sessionId: alarm.session_id,
      });
      await updateAlarm(alarm.session_id, { reminded_at: new Date().toISOString() });
      results.push({ sessionId: alarm.session_id, kind: 'reminder', ...result });
    }

    return NextResponse.json(
      {
        ok: true,
        active: active.length,
        due: due.length,
        reminders: reminders.length,
        results,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    await logEvent('tick-failed', null, String((err as Error).message));
    return NextResponse.json({ error: String((err as Error).message) }, { status: 500 });
  }
}

/**
 * pg_cron calls this with an HTTP POST, so the same tick answers both methods.
 */
export async function POST(req: Request) {
  return GET(req);
}
