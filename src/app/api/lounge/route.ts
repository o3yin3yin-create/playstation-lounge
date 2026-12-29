import { NextResponse } from 'next/server';
import { centralStore, isStaleClientEpoch, isStaleClientVersion, normalizeDeviceNames } from '../../../lib/serverStore';
import type { LoungeServerState } from '../../../lib/serverStore';
import { authenticateRequest } from '../../../lib/serverAuth';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

/**
 * State that goes back to a browser. The password hashes never leave the server,
 * not even inside a rejection that carries the fresh state.
 */
/** How much finished work rides along on every sync. Older rows live behind /api/lounge/history. */
const HISTORY_DAYS = 30;

function isOlderThanDays(iso: string | undefined, days: number) {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t < Date.now() - days * 86_400_000;
}

/**
 * The browser gets the shop it is working in, not its whole archive: finished
 * sessions and expenses older than 30 days are left on the server and fetched
 * only when someone opens the history. Active sessions are always included.
 */
function trimHistory(state: LoungeServerState): LoungeServerState {
  const sessions = state.sessions.filter(
    (s) => s.status === 'active' || !isOlderThanDays(s.startTime, HISTORY_DAYS)
  );
  const expenses = state.expenses.filter((e) => !isOlderThanDays(e.date, HISTORY_DAYS));
  return { ...state, sessions, expenses };
}

function browserState(state?: LoungeServerState | null) {
  if (!state) return state;
  return normalizeDeviceNames({ ...trimHistory(state), auth: { adminPassword: '', itPassword: '' } });
}

export async function GET(req: Request) {
  try {
    const auth = authenticateRequest(req);
    // Read the cloud row first: a warm instance must not answer with the state
    // it happened to start with, or a reset made elsewhere never shows up here.
    const state = await centralStore.getFreshState(auth.role);

    return NextResponse.json(state, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to retrieve state' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // 1. Enforce Server-Side Authorization: Only authenticated Admin or IT can update state!
    const auth = authenticateRequest(req);
    if (!auth.authenticated || (auth.role !== 'admin' && auth.role !== 'it')) {
      return NextResponse.json(
        { error: 'Unauthorized: Staff credentials required to perform state modifications.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    // The audit log is computed from the state before and after the write, so a
    // browser never decides what gets recorded.
    const beforeState = await centralStore.getFreshState('it').catch(() => null);

    // Patch writes: only what changed is sent, so a second device editing a
    // different field is merged instead of overwritten.
    if (body.patch && typeof body.patch === 'object') {
      const result = await centralStore.applyPatch(body.patch, body.resetEpoch, body.baseVersion);
      if (!result.ok && result.code === 'STALE_CLIENT') {
        // This browser was built on an older version than the one in the store.
        // Its patch is not applied at all; it gets the fresh state and resyncs.
        return NextResponse.json(
          {
            success: false,
            code: 'STALE_CLIENT',
            error: 'A newer version was saved by another device; this browser is out of date.',
            state: browserState(result.state),
          },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      if (!result.ok && result.code === 'STALE_RESET_EPOCH') {
        return NextResponse.json(
          {
            success: false,
            code: 'STALE_RESET_EPOCH',
            error: 'State was reset on the server; this device is out of date.',
            state: browserState(result.state),
          },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      if (!result.ok) {
        console.error('[API /api/lounge] patch rejected:', result.error);
        return NextResponse.json(
          { success: false, error: `State was not saved: ${result.error}` },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }

      if (result.state) {
        await centralStore.logStateChange(beforeState, result.state, auth.role);
      }

      return NextResponse.json(
        { success: true, version: result.state?.version, state: browserState(result.state) },
        { headers: NO_STORE_HEADERS }
      );
    }

    await centralStore.ensureInitialized();

    // The legacy whole-state write carries the same guard: a browser that still
    // holds pre-reset rows must not be able to write them back.
    if (isStaleClientEpoch(body.resetEpoch, centralStore.getState('it').resetEpoch)) {
      return NextResponse.json(
        {
          success: false,
          code: 'STALE_RESET_EPOCH',
          error: 'State was reset on the server; this device is out of date.',
          state: centralStore.getState(auth.role),
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    // A whole-state write is gated the same way: a browser holding an older copy
    // must never overwrite a newer state.
    const currentVersion = await centralStore.getCurrentVersion();
    if (isStaleClientVersion(body.baseVersion, currentVersion)) {
      return NextResponse.json(
        {
          success: false,
          code: 'STALE_CLIENT',
          error: 'A newer version was saved by another device; this browser is out of date.',
          state: browserState(centralStore.getState(auth.role)),
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    // 2. Perform sanitized state update. The server recomputes every closed
    //    bill itself, so the totals that arrive from the browser are never
    //    taken on trust.
    const { correctedSessionIds } = centralStore.updateState(body);

    // A save that never reached Supabase must fail loudly instead of looking
    // successful: the browser would otherwise show data that no longer exists
    // after the next cold start.
    const writeError = await centralStore.flush();
    if (writeError) {
      console.error('[API /api/lounge] state was not persisted:', writeError);
      return NextResponse.json(
        { success: false, error: `State was not saved to the database: ${writeError}` },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const state = centralStore.getState(auth.role);
    await centralStore.logStateChange(beforeState, centralStore.getState('it'), auth.role);

    if (correctedSessionIds.length > 0) {
      // The record is stored with the server's figures; the caller is told that
      // its number was rejected so it can adopt the corrected state.
      return NextResponse.json(
        {
          success: false,
          code: 'TOTAL_MISMATCH_CORRECTED',
          correctedSessionIds,
          state,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ success: true, state }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update state' }, { status: 500 });
  }
}
