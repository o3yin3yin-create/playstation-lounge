import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { centralStore } from '../../../../lib/serverStore';
import { authenticateRequest } from '../../../../lib/serverAuth';
import { getSupabase } from '../../../../lib/supabaseClient';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

/** Constant-time compare against the IT reset password held on the server. */
function passwordMatches(input: string): boolean {
  const expected = (process.env.IT_RESET_PASSWORD || '').trim();
  if (!expected || expected.length < 12) return false;
  const a = Buffer.from(input || '', 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * IT-only destructive reset.
 *   POST /api/admin/reset  { mode: 'operational' | 'full', password, confirm }
 *
 * The response carries the state as it was just before the wipe, so the client
 * can save a JSON backup before anything is lost.
 */
export async function POST(req: Request) {
  const auth = authenticateRequest(req);
  if (!auth.authenticated || auth.role !== 'it') {
    return NextResponse.json(
      { success: false, error: 'ممنوع: العملية دي لـ IT بس.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: { mode?: string; password?: string; confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'طلب غير صالح.' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const mode = body.mode === 'full' ? 'full' : body.mode === 'operational' ? 'operational' : null;
  if (!mode) {
    return NextResponse.json({ success: false, error: 'نوع التصفير غير معروف.' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  if ((body.confirm || '').trim() !== 'امسح') {
    return NextResponse.json(
      { success: false, error: 'اكتب كلمة «امسح» للتأكيد.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!passwordMatches(body.password || '')) {
    return NextResponse.json({ success: false, error: 'كلمة سر التصفير غلط.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  await centralStore.ensureInitialized();
  const result = await centralStore.resetData(mode);

  if (!result.ok) {
    // A reset that did not reach the database is reported as a failure: saying
    // it worked while the old rows survive is the bug this route exists to fix.
    console.error('[reset] did not persist:', result.error);
    return NextResponse.json(
      {
        success: false,
        error: `التصفير متمسحش في قاعدة البيانات: ${result.error || 'سبب غير معروف'}`,
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const { snapshot, state } = result;

  // Archived months live in their own table, outside the store state.
  let archiveCleared = false;
  const supabase = getSupabase();
  if (supabase) {
    const { error } = await supabase.from('lounge_archives').delete().neq('month', '');
    archiveCleared = !error;
    if (error) console.error('[reset] archive clear failed:', error.message);
  }

  // Never hand password hashes back to the browser.
  const safeSnapshot = { ...((snapshot || {}) as unknown as Record<string, unknown>) };
  delete safeSnapshot.auth;

  return NextResponse.json(
    {
      success: true,
      mode,
      archiveCleared,
      clearedAt: state?.resetAt || new Date().toISOString(),
      resetEpoch: state?.resetEpoch,
      version: state?.version,
      backup: safeSnapshot,
    },
    { headers: NO_STORE_HEADERS }
  );
}
