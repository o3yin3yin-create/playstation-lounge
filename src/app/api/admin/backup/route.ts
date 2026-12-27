import { NextResponse } from 'next/server';
import { centralStore } from '../../../../lib/serverStore';
import { authenticateRequest } from '../../../../lib/serverAuth';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

/**
 * Admin-only "backup now": writes an immediate snapshot row to lounge_backups.
 */
export async function POST(req: Request) {
  try {
    const auth = authenticateRequest(req);
    if (!auth.authenticated || (auth.role !== 'admin' && auth.role !== 'it')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS });
    }

    await centralStore.ensureInitialized();
    const result = await centralStore.backupNow();

    if (!result.ok) {
      console.error('[API /api/admin/backup] backup failed:', result.error);
      return NextResponse.json(
        { success: false, error: result.error || 'Backup failed' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    console.error('[API /api/admin/backup] unexpected error:', error?.message || error);
    return NextResponse.json({ error: 'Backup failed' }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
