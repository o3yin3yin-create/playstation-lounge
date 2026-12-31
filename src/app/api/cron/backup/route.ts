import { NextResponse } from 'next/server';
import { buildSnapshot, cairoDay, logBackupRun, mirrorToGithub, storeSnapshot } from '../../../../lib/backup';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * The nightly snapshot: GET /api/cron/backup, called by the database every
 * night at 04:00 Cairo time (pg_cron, the same way the session alarms run).
 *
 * It writes one file per day to a private repository and keeps thirty of them.
 * A failure is logged as loudly as a success: a backup that stopped running
 * without anyone noticing is worse than no backup at all.
 */
function authorized(req: Request) {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) return false;
  const header = req.headers.get('x-cron-secret') || '';
  const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  return header === secret || bearer === secret;
}

export async function GET(req: Request) {
  return run(req);
}

/** pg_cron calls this with net.http_post, so the tick answers to POST too. */
export async function POST(req: Request) {
  return run(req);
}

async function run(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const day = cairoDay();

  const built = await buildSnapshot();
  if (!built.ok) {
    await logBackupRun(day, false, `snapshot failed: ${built.error}`, null);
    return NextResponse.json({ ok: false, error: built.error }, { status: 500 });
  }

  const stored = await storeSnapshot(built.snapshot, day);
  const version = built.snapshot.source.version;
  if (!stored.ok) {
    await logBackupRun(day, false, `push failed: ${stored.error}`, version);
    return NextResponse.json({ ok: false, error: stored.error }, { status: 502 });
  }

  const mirror = await mirrorToGithub(built.snapshot, day).catch((err) => `github error: ${String(err).slice(0, 80)}`);
  const detail =
    `${stored.path} · ${built.snapshot.counts.invoices} invoices · ${built.snapshot.counts.expenses} expenses · ` +
    `${built.snapshot.counts.customers} customers · pruned ${stored.pruned?.length || 0}` +
    (mirror ? ` · github: ${mirror}` : '');
  await logBackupRun(day, true, detail, version);

  return NextResponse.json(
    { ok: true, day, path: stored.path, pruned: stored.pruned, counts: built.snapshot.counts, version },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
