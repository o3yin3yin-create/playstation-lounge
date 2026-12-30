import fs from 'fs';
import path from 'path';
import {
  Device,
  Game,
  MenuItem,
  GameSession,
  Expense,
  Shift,
  CustomerLoyalty,
  MaintenanceItem,
  Tournament,
  LoungeSettings,
  AuthSettings,
  SessionOrderItem,
  UserRole
} from '../types';
import {
  initialDevices,
  initialGames,
  initialMenuItems,
  initialSessions,
  initialExpenses,
  initialCustomers,
  initialMaintenance,
  initialTournaments,
  initialShift
} from './mockData';
import {
  defaultLoungeSettings,
  defaultAuthSettings,
  finalizeSessionTotals,
} from './calculations';
import { sanitizeMoney, sanitizeQuantity, sanitizeText } from './financialSecurity';
import { getSupabase, isSupabaseConfigured } from './supabaseClient';
import { hashPassword, verifyPasswordHash, isPasswordHash } from './serverAuth';

export interface LoungeServerState {
  devices: Device[];
  games: Game[];
  menuItems: MenuItem[];
  sessions: GameSession[];
  expenses: Expense[];
  customers: CustomerLoyalty[];
  maintenance: MaintenanceItem[];
  tournaments: Tournament[];
  currentShift: Shift;
  settings: LoungeSettings;
  auth: AuthSettings;
  version: number;
  /**
   * Bumped on every IT reset. A browser that holds an older epoch is holding
   * data the reset already deleted, so its writes are refused and its cache is
   * thrown away instead of being merged back in.
   */
  resetEpoch?: number;
  /** When the last reset ran, ISO string. */
  resetAt?: string;
}

import os from 'os';

const isServerless = !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME || !!process.env.LAMBDA_TASK_ROOT;
const DATA_DIR = isServerless ? path.join(os.tmpdir(), 'playstation-data') : path.join(process.cwd(), 'data');
/**
 * A patch carries only what changed. Arrays are keyed by `id`; deletions must
 * be listed explicitly so a merge can never resurrect a removed row.
 */
export interface StatePatch {
  devices?: Device[];
  games?: Game[];
  menuItems?: MenuItem[];
  sessions?: GameSession[];
  expenses?: Expense[];
  customers?: CustomerLoyalty[];
  maintenance?: MaintenanceItem[];
  tournaments?: Tournament[];
  settings?: Partial<LoungeSettings>;
  currentShift?: Partial<Shift>;
  deleted?: Partial<Record<'devices' | 'games' | 'menuItems' | 'sessions' | 'expenses' | 'customers' | 'maintenance' | 'tournaments', string[]>>;
}

const KEYED_COLLECTIONS = [
  'devices',
  'games',
  'menuItems',
  'sessions',
  'expenses',
  'customers',
  'maintenance',
  'tournaments',
] as const;

/**
 * The lounge's printed cafe menu, merged into the store once.
 *
 * Matching is by Arabic name: an item the owner already typed keeps its id and
 * category and only takes the printed price and the English name, so the menu
 * never ends up with two of the same drink. Items that are not on the printed
 * menu are left exactly as they are.
 */
export function applyPrintedMenuSeed(state: LoungeServerState): LoungeServerState | null {
  if ((state.settings?.menuSeedVersion ?? 0) >= 1) return null;

  const norm = (value: string) => (value || '').replace(/\s+/g, ' ').trim();
  const byName = new Map<string, MenuItem>();
  for (const item of state.menuItems || []) byName.set(norm(item.name), item);

  const next: MenuItem[] = (state.menuItems || []).map((m) => ({ ...m }));
  const indexByName = new Map<string, number>();
  next.forEach((m, i) => indexByName.set(norm(m.name), i));

  for (const seedItem of initialMenuItems) {
    const key = norm(seedItem.name);
    const existingIndex = indexByName.get(key);
    if (existingIndex === undefined) {
      next.push({ ...seedItem });
      indexByName.set(key, next.length - 1);
    } else {
      const existing = next[existingIndex];
      next[existingIndex] = {
        ...existing,
        price: seedItem.price,
        nameEn: existing.nameEn || seedItem.nameEn,
      };
    }
  }

  return {
    ...state,
    menuItems: next,
    settings: { ...state.settings, menuSeedVersion: 1 },
  };
}

export function mergePatch(base: LoungeServerState, patch: StatePatch): LoungeServerState {
  const merged: any = { ...base };

  for (const key of KEYED_COLLECTIONS) {
    const incoming = (patch as any)[key];
    const deletedIds = new Set<string>((patch.deleted && (patch.deleted as any)[key]) || []);
    if (!Array.isArray(incoming) && deletedIds.size === 0) continue;

    const byId = new Map<string, any>();
    for (const item of ((base as any)[key] || [])) {
      if (!deletedIds.has(item.id)) byId.set(item.id, item);
    }
    for (const item of (incoming || [])) {
      if (!item || !item.id || deletedIds.has(item.id)) continue;
      byId.set(item.id, item);
    }
    merged[key] = Array.from(byId.values());
  }

  if (patch.settings) merged.settings = { ...base.settings, ...patch.settings };
  if (patch.currentShift) merged.currentShift = { ...base.currentShift, ...patch.currentShift };

  return merged as LoungeServerState;
}

/**
 * The state left behind by an IT reset.
 *
 * `operational` wipes the running business (sessions, invoices, expenses,
 * loyalty history, maintenance, tournaments, the shift) and keeps the shop's
 * setup: consoles, games, the menu and its prices, settings and logins.
 * `full` additionally puts the setup back to the shipped defaults.
 */
export function buildResetState(base: LoungeServerState, mode: 'operational' | 'full'): LoungeServerState {
  const closedShift = { ...initialShift, status: 'closed' as const } as LoungeServerState['currentShift'];
  const common = {
    auth: base.auth,
    version: (base.version || 0) + 1,
    resetEpoch: (base.resetEpoch || 0) + 1,
    resetAt: new Date().toISOString(),
  };

  if (mode === 'full') {
    return {
      devices: initialDevices.map((d) => ({ ...d, status: 'available' as const })),
      games: initialGames,
      menuItems: initialMenuItems,
      sessions: [],
      expenses: [],
      customers: [],
      maintenance: [],
      tournaments: [],
      currentShift: closedShift,
      settings: defaultLoungeSettings,
      ...common,
    };
  }

  return {
    ...base,
    sessions: [],
    expenses: [],
    customers: [],
    maintenance: [],
    tournaments: [],
    currentShift: closedShift,
    devices: (base.devices || []).map((d) => ({ ...d, status: 'available' as const })),
    ...common,
  };
}

/**
 * A browser that has not finished loading the state yet still holds an empty
 * cache, and a diff computed against the real state then looks like "the user
 * deleted everything". Wiping a whole collection that way is never an ordinary
 * edit: the menu, the consoles and the games are only ever emptied on purpose,
 * through the IT reset, which does not go through a patch.
 */
const PROTECTED_COLLECTIONS = ['devices', 'games', 'menuItems'] as const;

export function dropCollectionWipes(base: LoungeServerState, merged: LoungeServerState): string[] {
  const blocked: string[] = [];
  for (const key of PROTECTED_COLLECTIONS) {
    const before = (base as any)[key];
    const after = (merged as any)[key];
    if (Array.isArray(before) && before.length > 0 && Array.isArray(after) && after.length === 0) {
      (merged as any)[key] = before;
      blocked.push(key);
    }
  }
  return blocked;
}

/**
 * The browser describes a session; it never owns an invoice.
 *
 * A device that read the shop as a guest (no money fields, no orders, no
 * customer name) and then wrote its copy back erased every closed bill in the
 * shop: the patch carried the whole sessions array, and the merge took it as
 * the truth. So a closed session's figures always come from the server's own
 * copy, and a session this write closes has its totals computed here.
 */
export function protectBookedInvoices(
  base: LoungeServerState,
  merged: LoungeServerState,
  settings: LoungeSettings = defaultLoungeSettings
): string[] {
  const known = new Map<string, GameSession>((base.sessions || []).map((s) => [s.id, s]));
  const kept: string[] = [];

  merged.sessions = (merged.sessions || []).map((session) => {
    const previous = known.get(session.id);

    if (previous && previous.status === 'completed') {
      // History is written once. Nothing an arriving payload says about a
      // closed bill is taken: not the totals, not the orders, not the payer.
      kept.push(session.id);
      return {
        ...session,
        status: 'completed' as const,
        endTime: previous.endTime,
        totalTimeMinutes: previous.totalTimeMinutes,
        totalTimeCost: previous.totalTimeCost,
        totalOrdersCost: previous.totalOrdersCost,
        grandTotal: previous.grandTotal,
        paymentMethod: previous.paymentMethod,
        discount: previous.discount,
        orders: previous.orders,
        customerName: previous.customerName,
        customerPhone: previous.customerPhone,
        paidInAdvance: previous.paidInAdvance,
      };
    }

    if (session.status === 'completed' && session.endTime) {
      // A bill closed by this write is priced by the server, the same way the
      // cashier's device prices it, instead of on the payload's word.
      return { ...session, ...finalizeSessionTotals(session, settings) };
    }

    return session;
  });

  return kept;
}

/**
 * A browser whose reset epoch is behind the server's is holding rows that a
 * reset already deleted. Its writes must not be merged, or the wipe comes back.
 */
export function isStaleClientEpoch(clientEpoch: unknown, serverEpoch: number | undefined): boolean {
  const client = typeof clientEpoch === 'number' && Number.isFinite(clientEpoch) ? clientEpoch : 0;
  const server = typeof serverEpoch === 'number' && Number.isFinite(serverEpoch) ? serverEpoch : 0;
  return client < server;
}

/**
 * A write names the version it was built on. A browser holding an older copy has
 * already missed a change another device saved, so its rows are not merged into
 * the newer state: it is told to resync instead.
 *
 * A write that names no version at all is treated as stale, because the server
 * cannot tell what it was built on.
 */
export function isStaleClientVersion(clientVersion: unknown, serverVersion: number | undefined): boolean {
  const server = typeof serverVersion === 'number' && Number.isFinite(serverVersion) ? serverVersion : 0;
  if (typeof clientVersion !== 'number' || !Number.isFinite(clientVersion)) return true;
  return clientVersion < server;
}

/**
 * The consoles used to be saved as "screen 1", "screen 2"... in English. A
 * session keeps the name it was opened with, so old invoices and reports still
 * read that way. Every screen has an Arabic name now, and the shop is Arabic
 * end to end, so a stored name is resolved against the console it belongs to.
 */
const LEGACY_DEVICE_NAME = /^screen\s*(\d+)$/i;

export function arabicDeviceName(deviceId: string | undefined, storedName: string | undefined, devices: Device[]): string {
  const device = (devices || []).find((d) => d && d.id === deviceId);
  if (device && device.name) return device.name;
  const match = LEGACY_DEVICE_NAME.exec(String(storedName || '').trim());
  if (match) return `جهاز ${match[1]}`;
  return storedName || 'جهاز';
}

/** Resolve every stored console name to the name that console has today. */
export function normalizeDeviceNames(state: LoungeServerState): LoungeServerState {
  const devices = state.devices || [];
  const sessions = (state.sessions || []).map((s) => ({
    ...s,
    deviceName: arabicDeviceName(s.deviceId, s.deviceName, devices),
  }));
  const maintenance = (state.maintenance || []).map((m) => ({
    ...m,
    deviceName: arabicDeviceName(m.deviceId, (m as any).deviceName, devices),
  }));
  return { ...state, sessions, maintenance };
}

/** One audit row: what happened, to which record, for how much. */
export interface AuditRecord {
  action: 'create' | 'delete';
  entity: 'expense' | 'invoice';
  entityId: string;
  label: string;
  amount: number;
}

/**
 * What a write created or deleted among the money records.
 *
 * The server computes this itself from the state before and after the write, so
 * the log does not depend on the browser telling the truth about what it did.
 * A closed session is the invoice the cashier hands the customer.
 */
export function diffAuditEntries(before: LoungeServerState, after: LoungeServerState): AuditRecord[] {
  const out: AuditRecord[] = [];

  const collect = (
    key: 'expenses' | 'sessions',
    entity: 'expense' | 'invoice',
    label: (row: any) => string,
    amount: (row: any) => number,
    keep: (row: any) => boolean
  ) => {
    const prev = new Map<string, any>();
    for (const row of (((before as any)[key] || []) as any[])) {
      if (row && row.id && keep(row)) prev.set(row.id, row);
    }
    const next = new Map<string, any>();
    for (const row of (((after as any)[key] || []) as any[])) {
      if (row && row.id && keep(row)) next.set(row.id, row);
    }
    for (const [id, row] of Array.from(next)) {
      if (!prev.has(id)) {
        out.push({ action: 'create', entity, entityId: id, label: label(row), amount: amount(row) });
      }
    }
    for (const [id, row] of Array.from(prev)) {
      if (!next.has(id)) {
        out.push({ action: 'delete', entity, entityId: id, label: label(row), amount: amount(row) });
      }
    }
  };

  collect(
    'expenses',
    'expense',
    (e) => String(e.title || 'مصروف'),
    (e) => Number(e.amount) || 0,
    () => true
  );
  collect(
    'sessions',
    'invoice',
    (s) => `${s.deviceName || 'جهاز'} • ${s.customerName || 'عميل'}`,
    (s) => Number(s.grandTotal) || 0,
    (s) => s.status === 'completed'
  );

  return out;
}

const DB_FILE = path.join(DATA_DIR, 'lounge-db.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const ARCHIVES_DIR = path.join(DATA_DIR, 'archives');

/**
 * Ensure necessary storage directories exist safely
 */
function ensureStorageDirs() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    if (!fs.existsSync(ARCHIVES_DIR)) fs.mkdirSync(ARCHIVES_DIR, { recursive: true });
  } catch (err) {
    // Read-only filesystem safe fallback
  }
}

/**
 * Calculates retention cutoff date:
 * Policy: Retain at least 3 completed previous calendar months plus the ongoing current month.
 * Example (October 2026):
 * - Current month: Oct 2026
 * - 3 previous full months: Sep 2026, Aug 2026, Jul 2026
 * - Cutoff: 2026-07-01 00:00:00 (Everything from July 1 onwards remains active)
 * Only records older than the 3 completed previous months are safely archived to disk and rotated out.
 */
export function getRetentionCutoffDate(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth() - 3, 1, 0, 0, 0, 0);
}

/**
 * Split sessions and expenses into "still active" and "old enough to archive".
 * Pure: nothing is pruned until the archive write has actually succeeded.
 */
export function splitByRetention(state: LoungeServerState, now = new Date()): {
  activeSessions: GameSession[];
  activeExpenses: Expense[];
  archiveSessions: GameSession[];
  archiveExpenses: Expense[];
} {
  const cutoffTime = getRetentionCutoffDate(now).getTime();

  const activeSessions: GameSession[] = [];
  const archiveSessions: GameSession[] = [];
  for (const s of (state.sessions || [])) {
    if (s.status === 'active') {
      activeSessions.push(s);
      continue;
    }
    const sDate = s.startTime ? new Date(s.startTime).getTime() : NaN;
    if (isNaN(sDate) || sDate >= cutoffTime) activeSessions.push(s);
    else archiveSessions.push(s);
  }

  const activeExpenses: Expense[] = [];
  const archiveExpenses: Expense[] = [];
  for (const e of (state.expenses || [])) {
    const eDate = e.date ? new Date(e.date).getTime() : NaN;
    if (isNaN(eDate) || eDate >= cutoffTime) activeExpenses.push(e);
    else archiveExpenses.push(e);
  }

  return { activeSessions, activeExpenses, archiveSessions, archiveExpenses };
}

function monthKey(value?: string): string {
  return value && value.length >= 7 ? value.substring(0, 7) : 'legacy';
}

/**
 * Perform automatic daily backup snapshot
 */
function performDailyBackup(state: LoungeServerState) {
  try {
    ensureStorageDirs();
    const today = new Date().toISOString().split('T')[0];
    const backupFile = path.join(BACKUPS_DIR, `lounge-db-backup-${today}.json`);
    if (!fs.existsSync(backupFile)) {
      fs.writeFileSync(backupFile, JSON.stringify(state, null, 2), 'utf-8');
    }
  } catch (err) {
    console.error('Failed to create daily backup:', err);
  }
}

/**
 * Archive sessions and expenses older than 3 full previous months to monthly archive files,
 * then prune only those archived records from active state so that data is NEVER lost.
 */
function archiveAndPruneOldData(state: LoungeServerState): {
  prunedSessionsCount: number;
  prunedExpensesCount: number;
  activeSessions: GameSession[];
  activeExpenses: Expense[];
} {
  ensureStorageDirs();
  const cutoff = getRetentionCutoffDate();
  const cutoffTime = cutoff.getTime();

  const activeSessions: GameSession[] = [];
  const toArchiveSessions: GameSession[] = [];

  for (const s of (state.sessions || [])) {
    // Active sessions are never archived until closed
    if (s.status === 'active') {
      activeSessions.push(s);
      continue;
    }
    const sDate = s.startTime ? new Date(s.startTime).getTime() : NaN;
    if (isNaN(sDate) || sDate >= cutoffTime) {
      activeSessions.push(s);
    } else {
      toArchiveSessions.push(s);
    }
  }

  const activeExpenses: Expense[] = [];
  const toArchiveExpenses: Expense[] = [];

  for (const e of (state.expenses || [])) {
    const eDate = e.date ? new Date(e.date).getTime() : NaN;
    if (isNaN(eDate) || eDate >= cutoffTime) {
      activeExpenses.push(e);
    } else {
      toArchiveExpenses.push(e);
    }
  }

  // Safely write archived records to monthly archive JSON files
  if (toArchiveSessions.length > 0 || toArchiveExpenses.length > 0) {
    const sessionsByMonth: Record<string, GameSession[]> = {};
    for (const s of toArchiveSessions) {
      const ym = s.startTime && s.startTime.length >= 7 ? s.startTime.substring(0, 7) : 'legacy';
      if (!sessionsByMonth[ym]) sessionsByMonth[ym] = [];
      sessionsByMonth[ym].push(s);
    }

    const expensesByMonth: Record<string, Expense[]> = {};
    for (const e of toArchiveExpenses) {
      const ym = e.date && e.date.length >= 7 ? e.date.substring(0, 7) : 'legacy';
      if (!expensesByMonth[ym]) expensesByMonth[ym] = [];
      expensesByMonth[ym].push(e);
    }

    const allMonths = Array.from(new Set([...Object.keys(sessionsByMonth), ...Object.keys(expensesByMonth)]));
    for (const ym of allMonths) {
      const archiveFile = path.join(ARCHIVES_DIR, `lounge-archive-${ym}.json`);
      let existingArchive = { sessions: [] as GameSession[], expenses: [] as Expense[] };
      if (fs.existsSync(archiveFile)) {
        try {
          existingArchive = JSON.parse(fs.readFileSync(archiveFile, 'utf-8'));
        } catch {
          // ignore corrupted read
        }
      }

      const existingSessionIds = new Set(existingArchive.sessions.map((s) => s.id));
      for (const s of (sessionsByMonth[ym] || [])) {
        if (!existingSessionIds.has(s.id)) {
          existingArchive.sessions.push(s);
          existingSessionIds.add(s.id);
        }
      }

      const existingExpenseIds = new Set(existingArchive.expenses.map((e) => e.id));
      for (const e of (expensesByMonth[ym] || [])) {
        if (!existingExpenseIds.has(e.id)) {
          existingArchive.expenses.push(e);
          existingExpenseIds.add(e.id);
        }
      }

      fs.writeFileSync(archiveFile, JSON.stringify(existingArchive, null, 2), 'utf-8');
    }
  }

  return {
    prunedSessionsCount: toArchiveSessions.length,
    prunedExpensesCount: toArchiveExpenses.length,
    activeSessions,
    activeExpenses,
  };
}

// ---------------------------------------------------------------------------
// Credentials
// ---------------------------------------------------------------------------

// These two are only a compatibility fallback so an existing deployment does
// not lock itself out before ADMIN_PASSWORD / IT_PASSWORD are set on the host.
// They are published in git history, so treat them as compromised.
const LEGACY_ADMIN_PASSWORD = 'admin123';
const LEGACY_IT_PASSWORD = '3Yin-3Yin';

/**
 * Turn whatever credentials were stored before into salted scrypt hashes,
 * preferring the environment so rotating a passcode is a host-side change.
 */
// Hashing a passcode is deliberately slow, and the state is hydrated on every
// read now. The result only depends on the stored value and the env, so it is
// memoized instead of re-hashing scrypt on each request.
const credentialCache = new Map<string, AuthSettings>();

function normalizeCredentials(stored: any): AuthSettings {
  const envAdmin = (process.env.ADMIN_PASSWORD || '').trim();
  const envIt = (process.env.IT_PASSWORD || '').trim();

  const cacheKey = JSON.stringify([stored || {}, envAdmin, envIt]);
  const cached = credentialCache.get(cacheKey);
  if (cached) return { ...cached };

  let adminHash: string;
  let itHash: string;

  if (envAdmin) {
    adminHash = hashPassword(envAdmin);
  } else if (stored && typeof stored.adminPassword === 'string' && stored.adminPassword) {
    adminHash = isPasswordHash(stored.adminPassword)
      ? stored.adminPassword
      : hashPassword(stored.adminPassword);
  } else {
    adminHash = hashPassword(LEGACY_ADMIN_PASSWORD);
  }

  if (envIt) {
    itHash = hashPassword(envIt);
  } else if (stored && typeof stored.itPassword === 'string' && stored.itPassword) {
    itHash = isPasswordHash(stored.itPassword) ? stored.itPassword : hashPassword(stored.itPassword);
  } else {
    itHash = hashPassword(LEGACY_IT_PASSWORD);
  }

  if (!envAdmin || !envIt) {
    console.warn(
      '[auth] ADMIN_PASSWORD / IT_PASSWORD are not both set. The published default passcodes are still accepted until you set them on the host and rotate.'
    );
  }

  const result = { adminPassword: adminHash, itPassword: itHash };
  if (credentialCache.size > 20) credentialCache.clear();
  credentialCache.set(cacheKey, result);
  return { ...result };
}

/**
 * Guests (the customer-facing screens) get the venue status, not the books:
 * no customer names or phone numbers, no expenses, no cashier details.
 */
export function scrubForGuest(state: LoungeServerState): LoungeServerState {
  return {
    ...state,
    // The customer screen needs the floor, not the books: which console is busy
    // and for how long. No closed bill and no total ever leaves the server for a
    // guest, and a running session goes out with no rate and no order lines.
    sessions: (state.sessions || [])
      .filter((s) => s.status === 'active')
      .map((s) => ({
        id: s.id,
        deviceId: s.deviceId,
        deviceName: s.deviceName,
        status: 'active' as const,
        startTime: s.startTime,
        sessionType: s.sessionType,
        plannedMinutes: s.plannedMinutes,
        mode: s.mode,
        hourlyRate: 0,
        discount: 0,
        orders: [] as SessionOrderItem[],
      })) as GameSession[],
    expenses: [],
    customers: [],
    maintenance: [],
    tournaments: (state.tournaments || []).map((t) => ({
      ...t,
      participants: (t.participants || []).map((p) => ({
        id: p.id,
        name: p.name,
        phone: '',
        score: p.score,
      })),
    })),
    currentShift: {
      ...state.currentShift,
      cashierName: '',
      startingCash: 0,
      actualClosingCash: undefined,
      expectedCash: undefined,
      cashDifference: undefined,
    },
  };
}

// A bill may differ from the server's recomputation by rounding cents only;
// anything larger is a client bug or a tampered payload.
const TOTAL_TOLERANCE_EGP = 2;

class CentralLoungeStore {
  private state: LoungeServerState;
  private subscribers: Set<(state: LoungeServerState) => void> = new Set();
  private saveTimeout: NodeJS.Timeout | null = null;
  // Last write failure, surfaced to the API so a failed save is never silent.
  private lastWriteError: string | null = null;
  private menuSeeded = false;
  private pendingWrite: Promise<void> | null = null;
  private initPromise: Promise<void> | null = null;
  private lastCloudReadAt = 0;

  constructor() {
    this.state = this.loadInitial();
    if (isSupabaseConfigured()) {
      this.initPromise = this.initSupabaseSync();
    }
  }

  public async ensureInitialized(): Promise<void> {
    if (!isSupabaseConfigured()) return;
    if (!this.initPromise) {
      this.initPromise = this.initSupabaseSync();
    }
    await this.initPromise;
    await this.seedPrintedMenu();
  }

  /**
   * Merge the printed menu into the store once. Runs after the cloud state is
   * loaded, writes through the same compare-and-set path as any other change,
   * and never runs again because the state carries the seed version.
   */
  private async seedPrintedMenu(): Promise<void> {
    if (this.menuSeeded) return;
    this.menuSeeded = true;
    try {
      const base = (await this.readCloudState()) || this.state;
      const seeded = applyPrintedMenuSeed(base);
      if (!seeded) return;
      const merged = { ...seeded, version: (base.version || 0) + 1, auth: base.auth };
      const written = await this.casWrite(merged);
      if (written) {
        this.state = merged;
        this.notify();
      } else {
        this.menuSeeded = false;
      }
    } catch (err: any) {
      this.menuSeeded = false;
      console.error('[MenuSeed] failed:', err?.message || String(err));
    }
  }

  /**
   * Re-read the cloud row and adopt it when it is newer than the copy in this
   * process's memory.
   *
   * Every serverless instance keeps its own `this.state`. Without this, the
   * instance that did not handle a write keeps answering GETs with the state it
   * was started with - the reset (or any other change) simply never shows up
   * on a screen served by that instance.
   */
  public async refreshFromCloud(maxAgeMs = 0): Promise<void> {
    if (!isSupabaseConfigured()) return;
    if (maxAgeMs > 0 && Date.now() - this.lastCloudReadAt < maxAgeMs) return;
    this.lastCloudReadAt = Date.now();
    try {
      const fresh = await this.readCloudState();
      if (!fresh) return;
      if ((fresh.version || 0) >= (this.state.version || 0)) {
        this.state = fresh;
      }
    } catch (err: any) {
      console.error('[Supabase Sync] refresh failed:', err?.message || String(err));
    }
  }

  /** State for a request, read from the cloud first so every instance agrees. */
  public async getFreshState(role: UserRole = 'guest'): Promise<LoungeServerState> {
    await this.ensureInitialized();
    await this.refreshFromCloud(0);
    return this.getState(role);
  }

  private hydrateState(parsed: any): LoungeServerState {
    return {
      devices: Array.isArray(parsed.devices) && parsed.devices.length > 0 ? parsed.devices : initialDevices,
      games: Array.isArray(parsed.games) ? parsed.games : initialGames,
      menuItems: Array.isArray(parsed.menuItems) ? parsed.menuItems : initialMenuItems,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : initialSessions,
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : initialExpenses,
      customers: Array.isArray(parsed.customers) ? parsed.customers : initialCustomers,
      maintenance: Array.isArray(parsed.maintenance) ? parsed.maintenance : initialMaintenance,
      tournaments: Array.isArray(parsed.tournaments) ? parsed.tournaments : initialTournaments,
      currentShift: parsed.currentShift || initialShift,
      settings: parsed.settings || defaultLoungeSettings,
      auth: normalizeCredentials(parsed.auth),
      version: parsed.version || 1,
      resetEpoch: typeof parsed.resetEpoch === 'number' ? parsed.resetEpoch : 0,
      resetAt: typeof parsed.resetAt === 'string' ? parsed.resetAt : undefined,
    };
  }

  private loadInitial(): LoungeServerState {
    ensureStorageDirs();

    // 1. Try reading active db file
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.devices) && parsed.devices.length > 0) {
          const loaded = this.hydrateState(parsed);
          performDailyBackup(loaded);
          return loaded;
        }
      }
    } catch (err) {
      console.error('Failed to read lounge-db.json:', err);
    }

    // 2. Auto-Recovery: Search for the latest snapshot in backups directory
    try {
      if (fs.existsSync(BACKUPS_DIR)) {
        const backups = fs.readdirSync(BACKUPS_DIR)
          .filter(f => f.startsWith('lounge-db-backup-') && f.endsWith('.json'))
          .sort()
          .reverse();

        if (backups.length > 0) {
          const latestBackupPath = path.join(BACKUPS_DIR, backups[0]);
          console.warn(`[Auto-Recovery] Recovering state from latest backup snapshot: ${backups[0]}`);
          const raw = fs.readFileSync(latestBackupPath, 'utf-8');
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.devices) && parsed.devices.length > 0) {
            const recovered = this.hydrateState(parsed);
            this.persist(recovered);
            return recovered;
          }
        }
      }
    } catch (recoveryErr) {
      console.error('[Auto-Recovery] Recovery attempt failed:', recoveryErr);
    }

    // 3. Defaults fallback
    const defaultState: LoungeServerState = {
      devices: initialDevices,
      games: initialGames,
      menuItems: initialMenuItems,
      sessions: initialSessions,
      expenses: initialExpenses,
      customers: initialCustomers,
      maintenance: initialMaintenance,
      tournaments: initialTournaments,
      currentShift: initialShift,
      settings: defaultLoungeSettings,
      // Seed the passcodes through normalizeCredentials so a fresh install
      // honours ADMIN_PASSWORD / IT_PASSWORD (and the legacy defaults) instead
      // of starting with empty hashes that reject every login.
      auth: normalizeCredentials(defaultAuthSettings),
      version: 1
    };

    this.persist(defaultState);
    return defaultState;
  }

  /**
   * Atomic persistence with auto-backup, monthly archiving, and retention protection
   */
  private persist(stateToSave: LoungeServerState) {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }

    // The promise is created synchronously so a caller can await this exact
    // write with flush() right after a mutation, instead of racing the debounce.
    this.pendingWrite = new Promise<void>((resolve) => {
      this.saveTimeout = setTimeout(async () => {
        try {
          ensureStorageDirs();

          // 1. Automatic daily backup
          performDailyBackup(stateToSave);

          // 2. Archive records past the retention window. With Supabase the
          //    archive lands in lounge_archives first and only then are the
          //    records pruned; without it the old disk path is used.
          if (isSupabaseConfigured()) {
            const { activeSessions, activeExpenses, archiveSessions, archiveExpenses } = splitByRetention(stateToSave);
            if (archiveSessions.length > 0 || archiveExpenses.length > 0) {
              const archived = await this.archiveToSupabase(archiveSessions, archiveExpenses);
              if (archived) {
                stateToSave.sessions = activeSessions;
                stateToSave.expenses = activeExpenses;
                console.log(`[Archive] ${archiveSessions.length} sessions / ${archiveExpenses.length} expenses archived to Supabase.`);
              } else {
                console.error('[Archive] archive failed - nothing was pruned.');
              }
            }
          } else {
            const { activeSessions, activeExpenses } = archiveAndPruneOldData(stateToSave);
            stateToSave.sessions = activeSessions;
            stateToSave.expenses = activeExpenses;
          }

          // 3. Local mirror (best effort: the filesystem is ephemeral on
          //    Vercel, Supabase is the only durable copy).
          try {
            const tempFile = `${DB_FILE}.tmp.${Date.now()}`;
            fs.writeFileSync(tempFile, JSON.stringify(stateToSave, null, 2), 'utf-8');
            fs.renameSync(tempFile, DB_FILE);
          } catch (fsWriteErr) {
            // Read-only filesystem on serverless: expected, not an error.
          }
        } catch (e) {
          console.error('[Persist] Local persist failed:', e);
        }

        // 4. Cloud write: awaited here so flush() can report its outcome.
        if (isSupabaseConfigured()) {
          try {
            await this.syncToSupabase(stateToSave);
            this.lastWriteError = null;
          } catch (err: any) {
            this.lastWriteError = err?.message || String(err);
            console.error('[Supabase Sync] WRITE FAILED:', this.lastWriteError);
          }
        }
        resolve();
      }, 100);
    });
  }

  /**
   * Move records past the retention window into the `lounge_archives` table
   * (one row per month). Returns true only when every month was written, so the
   * caller can refuse to prune when the archive did not land.
   */
  private async archiveToSupabase(sessions: GameSession[], expenses: Expense[]): Promise<boolean> {
    const supabase = getSupabase();
    if (!supabase) return false;

    const byMonth = new Map<string, { sessions: GameSession[]; expenses: Expense[] }>();
    const bucket = (key: string) => {
      if (!byMonth.has(key)) byMonth.set(key, { sessions: [], expenses: [] });
      return byMonth.get(key)!;
    };
    for (const s of sessions) bucket(monthKey(s.startTime)).sessions.push(s);
    for (const e of expenses) bucket(monthKey(e.date)).expenses.push(e);

    for (const month of Array.from(byMonth.keys())) {
      const incoming = byMonth.get(month)!;
      const { data, error } = await supabase
        .from('lounge_archives')
        .select('data')
        .eq('month', month)
        .maybeSingle();

      if (error) {
        console.error('[Archive] READ FAILED for', month, ':', error.message);
        return false;
      }

      const existing: any = data?.data || { sessions: [], expenses: [] };
      const sessionIds = new Set((existing.sessions || []).map((s: any) => s.id));
      const expenseIds = new Set((existing.expenses || []).map((e: any) => e.id));
      const mergedSessions = [...(existing.sessions || [])];
      const mergedExpenses = [...(existing.expenses || [])];
      for (const s of incoming.sessions) if (!sessionIds.has(s.id)) { mergedSessions.push(s); sessionIds.add(s.id); }
      for (const e of incoming.expenses) if (!expenseIds.has(e.id)) { mergedExpenses.push(e); expenseIds.add(e.id); }

      const { error: writeError } = await supabase.from('lounge_archives').upsert({
        month,
        data: { sessions: mergedSessions, expenses: mergedExpenses },
        updated_at: new Date().toISOString(),
      });

      if (writeError) {
        console.error('[Archive] WRITE FAILED for', month, ':', writeError.message);
        return false;
      }
    }

    return true;
  }

  /** Months that have archived records, newest first. */
  public async listArchivedMonths(): Promise<string[]> {
    const supabase = getSupabase();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('lounge_archives')
      .select('month')
      .order('month', { ascending: false });
    if (error) {
      console.error('[Archive] list failed:', error.message);
      return [];
    }
    return (data || []).map((row: any) => row.month);
  }

  /** One archived month, or null when that month holds nothing. */
  public async getArchivedMonth(month: string): Promise<{ sessions: GameSession[]; expenses: Expense[] } | null> {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('lounge_archives')
      .select('data')
      .eq('month', month)
      .maybeSingle();
    if (error) {
      console.error('[Archive] read failed:', error.message);
      return null;
    }
    if (!data?.data) return null;
    return {
      sessions: data.data.sessions || [],
      expenses: data.data.expenses || [],
    };
  }

  /**
   * Just the version counter and reset epoch.
   *
   * An idle tab asks this instead of downloading the whole shop: a few bytes in
   * both directions, and the full state is fetched only when the number moved.
   */
  public async getVersion(): Promise<{ version: number; resetEpoch: number }> {
    const supabase = getSupabase();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('lounge_store')
          .select('version, resetEpoch:data->resetEpoch')
          .eq('key', 'main_state')
          .maybeSingle();
        if (!error && data) {
          return {
            version: Number((data as { version?: number }).version) || 0,
            resetEpoch: Number((data as { resetEpoch?: number }).resetEpoch) || 0,
          };
        }
      } catch {
        /* fall through to the in-memory copy */
      }
    }
    const local = this.getState('it');
    return { version: local?.version || 0, resetEpoch: local?.resetEpoch || 0 };
  }

  private async readCloudState(): Promise<LoungeServerState | null> {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('lounge_store')
      .select('data, version')
      .eq('key', 'main_state')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data?.data) return null;
    const state = this.hydrateState(data.data);
    state.version = typeof data.version === 'number' ? data.version : (data.data.version || 1);
    return state;
  }

  private async casWrite(state: LoungeServerState): Promise<boolean> {
    const supabase = getSupabase();
    if (!supabase) return false;
    const version = state.version || 1;
    const { data, error } = await supabase
      .from('lounge_store')
      .update({ data: state, version, updated_at: new Date().toISOString() })
      .eq('key', 'main_state')
      .lt('version', version)
      .select('key, version');
    if (error) throw new Error(error.message);
    return Array.isArray(data) && data.length > 0;
  }

  /**
   * Merge a patch onto the freshest cloud state and write it with a
   * compare-and-set.
   *
   * A patch only names the version it was built on. If the server has moved on
   * since, the browser is holding rows another device has already replaced, and
   * merging it is exactly how a stale cache deleted the consoles and their
   * prices. Such a write is refused with STALE_CLIENT and the fresh state goes
   * back, so the browser resyncs instead of writing over newer data.
   */
  public async applyPatch(
    patch: StatePatch,
    clientResetEpoch?: number,
    clientBaseVersion?: number
  ): Promise<{ ok: boolean; error?: string; code?: string; state?: LoungeServerState }> {
    await this.ensureInitialized();

    let base: LoungeServerState;
    try {
      base = (await this.readCloudState()) || this.state;
    } catch (err: any) {
      const message = err?.message || String(err);
      console.error('[Patch] could not read the cloud row:', message);
      return { ok: false, error: message };
    }

    // The reset deleted the rows this client is still carrying. Hand the
    // fresh state back instead of merging the deleted records in again.
    if (isStaleClientEpoch(clientResetEpoch, base.resetEpoch)) {
      this.state = base;
      return {
        ok: false,
        code: 'STALE_RESET_EPOCH',
        error: 'the data was reset on the server; this device is out of date',
        state: base,
      };
    }

    // The browser is behind the server. Its patch was computed against rows that
    // no longer exist, so it is never merged: the newer state wins and the
    // browser is told to resync.
    if (isStaleClientVersion(clientBaseVersion, base.version)) {
      this.state = base;
      return {
        ok: false,
        code: 'STALE_CLIENT',
        error: 'another device saved a newer version; this one is out of date',
        state: base,
      };
    }

    const merged = mergePatch(base, patch);
    merged.version = (base.version || 0) + 1;
    merged.auth = base.auth;
    dropCollectionWipes(base, merged);
    // The payload may have been built from a guest copy of the shop, which
    // carries no money. Closed bills are kept exactly as the server has them.
    const keptInvoices = protectBookedInvoices(base, merged, base.settings || defaultLoungeSettings);
    if (keptInvoices.length > 0) {
      console.log(`[Patch] kept the recorded figures of ${keptInvoices.length} closed invoices.`);
    }

    // Retention runs on every write path, not only the legacy full-state one:
    // records past the window move to lounge_archives first and are pruned
    // only when that write succeeded.
    if (isSupabaseConfigured()) {
      const { activeSessions, activeExpenses, archiveSessions, archiveExpenses } = splitByRetention(merged);
      if (archiveSessions.length > 0 || archiveExpenses.length > 0) {
        const archived = await this.archiveToSupabase(archiveSessions, archiveExpenses);
        if (archived) {
          merged.sessions = activeSessions;
          merged.expenses = activeExpenses;
        } else {
          console.error('[Archive] archive failed - keeping every record in the active state.');
        }
      }
    }

    if (!isSupabaseConfigured()) {
      this.state = merged;
      this.persist(merged);
      return { ok: true, state: merged };
    }

    try {
      const written = await this.casWrite(merged);
      if (written) {
        this.state = merged;
        this.notify();
        return { ok: true, state: merged };
      }
    } catch (err: any) {
      const message = err?.message || String(err);
      console.error('[Patch] WRITE FAILED:', message);
      return { ok: false, error: message };
    }

    // The row changed between the read and the write. Re-applying the patch on
    // top of the newer state would put the stale rows back, so it is refused.
    const fresh = await this.readCloudState().catch(() => null);
    const state = fresh || base;
    this.state = state;
    return {
      ok: false,
      code: 'STALE_CLIENT',
      error: 'another device saved a newer version; this one is out of date',
      state,
    };
  }

  /**
   * Append the audit rows for a write that just landed. The table is
   * append-only in the database itself, so this is the only way to touch it.
   */
  public async appendAudit(records: AuditRecord[], actor: { name: string; role: string }): Promise<void> {
    if (!records.length) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const rows = records.map((r) => ({
      action: r.action,
      entity: r.entity,
      entity_id: r.entityId,
      label: r.label,
      amount: r.amount,
      user_name: actor.name,
      user_role: actor.role,
    }));
    const { error } = await supabase.from('lounge_audit').insert(rows);
    if (error) console.error('[Audit] write failed:', error.message);
  }

  /** Log whatever a successful write created or deleted among money records. */
  public async logStateChange(before: LoungeServerState | null, after: LoungeServerState, role: UserRole): Promise<void> {
    if (!before || !after) return;
    const records = diffAuditEntries(before, after);
    if (!records.length) return;
    const cashier = String((after.currentShift && (after.currentShift as any).cashierName) || '').trim();
    const actor = { name: cashier || (role === 'it' ? 'IT' : 'Admin'), role };
    await this.appendAudit(records, actor);
  }

  /** Newest first. Read-only: nothing in the app updates or deletes these rows. */
  public async listAudit(limit = 200): Promise<any[]> {
    const supabase = getSupabase();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('lounge_audit')
      .select('id, created_at, action, entity, entity_id, label, amount, user_name, user_role')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('[Audit] read failed:', error.message);
      return [];
    }
    // The slice happens here, not in the query: a range header on this table
    // came back with a single row instead of the page that was asked for.
    return (data || []).slice(0, limit);
  }

  /** The version the store is at right now, read from the cloud row first. */
  public async getCurrentVersion(): Promise<number> {
    try {
      const cloud = await this.readCloudState();
      if (cloud) return cloud.version || 0;
    } catch (err: any) {
      console.error('[Version] could not read the cloud row:', err?.message || err);
    }
    return this.state.version || 0;
  }

  /**
   * Wait for the pending cloud write and surface its failure to the caller.
   * Returns the error message, or null when the state is safely stored.
   */
  public async flush(): Promise<string | null> {
    if (this.pendingWrite) {
      await this.pendingWrite;
    }
    return this.lastWriteError;
  }

  /** Force an immediate cloud snapshot (admin "backup now"). */
  public async backupNow(): Promise<{ ok: boolean; error?: string }> {
    const supabase = getSupabase();
    if (!supabase) return { ok: false, error: 'Supabase is not configured' };
    const stamp = new Date().toISOString();
    const day = `${stamp.split('T')[0]}T${stamp.split('T')[1].slice(0, 8)}Z`;
    try {
      const { error } = await supabase.from('lounge_backups').upsert({
        day,
        data: this.state,
        created_at: stamp,
      });
      if (error) {
        console.error('[Backup] Manual backup failed:', error.message);
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err: any) {
      const message = err?.message || String(err);
      console.error('[Backup] Manual backup failed:', message);
      return { ok: false, error: message };
    }
  }

  private async initSupabaseSync() {
    const supabase = getSupabase();
    if (!supabase) return;

    try {
      const { data, error } = await supabase
        .from('lounge_store')
        .select('data, version, updated_at')
        .eq('key', 'main_state')
        .maybeSingle();

      if (error) {
        console.error('[Supabase Sync] READ FAILED:', error.message);
        return;
      }

      if (data && data.data) {
        // Supabase is the source of truth. The row is adopted as-is; an empty
        // collection is a real state (someone cleared it), never a reason to
        // overwrite the cloud copy with seeds.
        console.log('[Supabase Sync] Loaded cloud state, version', data.version);
        const cloudState = this.hydrateState(data.data);
        cloudState.version = typeof data.version === 'number' ? data.version : (data.data.version || 1);
        this.state = cloudState;
        try {
          ensureStorageDirs();
          const tempFile = `${DB_FILE}.tmp.${Date.now()}`;
          fs.writeFileSync(tempFile, JSON.stringify(cloudState, null, 2), 'utf-8');
          fs.renameSync(tempFile, DB_FILE);
        } catch {}
        this.notify();
        return;
      }

      // No row at all: first run, seed it once.
      console.log('[Supabase Sync] No stored row - seeding the cloud with the initial state.');
      const seed = { ...this.state, version: 1 };
      this.state = seed;
      const { error: seedError } = await supabase.from('lounge_store').upsert({
        key: 'main_state',
        data: seed,
        version: 1,
        updated_at: new Date().toISOString(),
      });
      if (seedError) {
        console.error('[Supabase Sync] SEED FAILED:', seedError.message);
      }
    } catch (err: any) {
      console.error('[Supabase Sync] Init failed:', err?.message || err);
    }
  }

  private async syncToSupabase(stateToSave: LoungeServerState): Promise<void> {
    const supabase = getSupabase();
    if (!supabase) return;

    const attempt = async (state: LoungeServerState): Promise<boolean> => {
      const version = state.version || 1;
      const { data, error } = await supabase
        .from('lounge_store')
        .update({ data: state, version, updated_at: new Date().toISOString() })
        .eq('key', 'main_state')
        .lt('version', version)
        .select('key, version');

      if (error) {
        throw new Error(error.message);
      }
      return Array.isArray(data) && data.length > 0;
    };

    let written = await attempt(stateToSave);

    if (!written) {
      const { data: fresh, error: readError } = await supabase
        .from('lounge_store')
        .select('data, version')
        .eq('key', 'main_state')
        .maybeSingle();

      if (readError) {
        throw new Error(`conflict re-read failed: ${readError.message}`);
      }

      const cloudVersion = typeof fresh?.version === 'number' ? fresh.version : 0;
      const localVersion = stateToSave.version || 1;

      if (fresh?.data && cloudVersion > localVersion) {
        const cloudState = this.hydrateState(fresh.data);
        cloudState.version = cloudVersion;
        this.state = cloudState;
        this.notify();
        console.warn(`[Supabase Sync] Local v${localVersion} rejected, cloud v${cloudVersion} adopted.`);
        return;
      }

      const retryState: LoungeServerState = { ...stateToSave, version: Math.max(localVersion, cloudVersion) + 1 };
      this.state = retryState;
      written = await attempt(retryState);
      if (!written) {
        throw new Error('compare-and-set rejected twice');
      }
      console.warn('[Supabase Sync] Conflict resolved, retried once with a higher version.');
    }

    this.lastWriteError = null;

    const today = new Date().toISOString().split('T')[0];
    const { error: backupError } = await supabase.from('lounge_backups').upsert({
      day: today,
      data: this.state,
      created_at: new Date().toISOString(),
    });
    if (backupError) {
      console.error('[Supabase Sync] Daily backup failed:', backupError.message);
    }
  }

  /**
   * Internal complete state (Contains passwords, only used server-side)
   */
  public getInternalState(): LoungeServerState {
    return this.state;
  }

  /**
   * Public state. Credentials never leave the server in any role: the IT panel
   * can set a passcode but cannot read one back. Guests get a scrubbed copy
   * without customer contact details or money records.
   */
  public getState(role: UserRole = 'guest'): LoungeServerState {
    const sanitized: LoungeServerState = normalizeDeviceNames({
      ...this.state,
      auth: { adminPassword: '', itPassword: '' },
    });
    return role === 'admin' || role === 'it' ? sanitized : scrubForGuest(sanitized);
  }

  /**
   * Constant-time safe password verification on the server
   */
  public verifyPassword(password: string): { valid: boolean; role: UserRole } {
    if (!password || typeof password !== 'string') {
      return { valid: false, role: 'guest' };
    }
    const clean = password.trim();

    if (verifyPasswordHash(clean, this.state.auth.itPassword)) {
      return { valid: true, role: 'it' };
    }

    // The old default passcode is sometimes typed with an underscore instead of
    // the dash. Only tolerated while that default is still in use.
    if (
      !process.env.IT_PASSWORD &&
      (clean === '3Yin_3Yin' || clean.toLowerCase() === '3yin_3yin') &&
      verifyPasswordHash(LEGACY_IT_PASSWORD, this.state.auth.itPassword)
    ) {
      return { valid: true, role: 'it' };
    }

    if (verifyPasswordHash(clean, this.state.auth.adminPassword)) {
      return { valid: true, role: 'admin' };
    }

    return { valid: false, role: 'guest' };
  }

  /**
   * Securely update Admin or IT Master password on server
   */
  public updatePassword(target: 'admin' | 'it', newPassword: string): boolean {
    if (!newPassword || newPassword.trim().length < 3) {
      return false;
    }

    const pinned = (target === 'admin' ? process.env.ADMIN_PASSWORD : process.env.IT_PASSWORD) || '';
    if (pinned.trim()) {
      console.warn(
        `[auth] Refusing to change the ${target} passcode: it is pinned by an environment variable. Change it on the host instead.`
      );
      return false;
    }

    const hash = hashPassword(newPassword.trim());
    if (target === 'admin') {
      this.state.auth = { ...this.state.auth, adminPassword: hash };
    } else if (target === 'it') {
      this.state.auth = { ...this.state.auth, itPassword: hash };
    }

    this.state.version = (this.state.version || 0) + 1;
    this.persist(this.state);
    this.notify();
    return true;
  }

  /**
   * Sanitized state update with anti-wipe protection & financial defense
   */
  /**
   * IT-only destructive reset. Wipes the operational records and bumps the
   * reset epoch, so every browser can tell that the data it is holding was
   * deleted on purpose.
   *
   * The wipe is written to Supabase with a compare-and-set retry loop and only
   * reported as done when that write actually landed: a reset that silently
   * lost to a version conflict is exactly what made the button look broken.
   */
  public async resetData(mode: 'operational' | 'full'): Promise<{
    ok: boolean;
    error?: string;
    snapshot?: LoungeServerState;
    state?: LoungeServerState;
  }> {
    await this.ensureInitialized();

    let lastError = 'reset could not be written';

    for (let attempt = 0; attempt < 3; attempt++) {
      let base: LoungeServerState;
      try {
        base = (await this.readCloudState()) || this.state;
      } catch (err: any) {
        lastError = err?.message || String(err);
        console.error('[Reset] could not read the current state:', lastError);
        continue;
      }

      const snapshot = JSON.parse(JSON.stringify(base)) as LoungeServerState;
      const next = buildResetState(base, mode);

      if (!isSupabaseConfigured()) {
        this.state = next;
        this.persist(next);
        this.notify();
        return { ok: true, snapshot, state: next };
      }

      try {
        const written = await this.casWrite(next);
        if (written) {
          this.state = next;
          this.writeLocalMirror(next);
          this.notify();
          console.log(`[Reset] ${mode} reset written, version ${next.version}, epoch ${next.resetEpoch}.`);
          return { ok: true, snapshot, state: next };
        }
        lastError = 'another write landed first (version conflict)';
      } catch (err: any) {
        lastError = err?.message || String(err);
      }
      console.error('[Reset] write attempt failed:', lastError);
    }

    return { ok: false, error: lastError };
  }

  /**
   * Local mirror of the state, written immediately instead of through the
   * debounced persist path. On Vercel the filesystem is ephemeral, so this is
   * only a warm-instance convenience and never the source of truth.
   */
  private writeLocalMirror(stateToSave: LoungeServerState) {
    try {
      ensureStorageDirs();
      const tempFile = `${DB_FILE}.tmp.${Date.now()}`;
      fs.writeFileSync(tempFile, JSON.stringify(stateToSave, null, 2), 'utf-8');
      fs.renameSync(tempFile, DB_FILE);
    } catch {
      // Read-only filesystem on serverless: expected, not an error.
    }
  }

  public updateState(
    updates: Partial<Omit<LoungeServerState, 'version' | 'auth'>>
  ): { correctedSessionIds: string[] } {
    // 1. Only known top-level collections may be written, which blocks prototype
    // pollution and stops a client from inventing new keys in the store.
    const ALLOWED_KEYS = [
      'devices',
      'games',
      'menuItems',
      'sessions',
      'expenses',
      'customers',
      'maintenance',
      'tournaments',
      'currentShift',
      'settings',
    ];

    const safeUpdates: Record<string, any> = {};
    for (const key of Object.keys(updates || {})) {
      if (!ALLOWED_KEYS.includes(key)) {
        continue;
      }
      safeUpdates[key] = (updates as any)[key];
    }

    const correctedSessionIds: string[] = [];

    // 2. Anti-Wipe Protection: Never allow client to wipe populated devices
    if (this.state.devices && this.state.devices.length > 0 && Array.isArray(safeUpdates.devices) && safeUpdates.devices.length === 0) {
      delete safeUpdates.devices;
    }

    // 3. Financial integrity validation on incoming devices
    if (Array.isArray(safeUpdates.devices)) {
      safeUpdates.devices = safeUpdates.devices.map((d: Device) => ({
        ...d,
        hourlyRateSingle: sanitizeMoney(d.hourlyRateSingle, 0, 50_000),
        hourlyRateMulti: sanitizeMoney(d.hourlyRateMulti, 0, 50_000),
      }));
    }

    // 4. Financial integrity validation on incoming menuItems
    if (Array.isArray(safeUpdates.menuItems)) {
      safeUpdates.menuItems = safeUpdates.menuItems.map((m: MenuItem) => ({
        ...m,
        price: sanitizeMoney(m.price, 0, 50_000),
      }));
    }

    // 5. Sessions: re-price every order from the menu, and recompute the bill on
    // the server with the same function the cashier's device used. The client's
    // total is never trusted; a mismatch is reported back and corrected.
    if (Array.isArray(safeUpdates.sessions)) {
      const menuItems: MenuItem[] = Array.isArray(safeUpdates.menuItems)
        ? safeUpdates.menuItems
        : this.state.menuItems;
      const settings: LoungeSettings = safeUpdates.settings || this.state.settings;
      const existingSessions = new Map(this.state.sessions.map((s) => [s.id, s]));

      safeUpdates.sessions = safeUpdates.sessions.map((raw: GameSession) => {
        const orders: SessionOrderItem[] = Array.isArray(raw.orders)
          ? raw.orders.map((order) => {
              const menuItem = menuItems.find((m) => m.id === order.menuItemId);
              return {
                ...order,
                name: sanitizeText(order.name, 80),
                price: menuItem
                  ? sanitizeMoney(menuItem.price, 0, 50_000)
                  : sanitizeMoney(order.price, 0, 50_000),
                quantity: sanitizeQuantity(order.quantity, 50),
              };
            })
          : [];

        const session: GameSession = {
          ...raw,
          deviceName: sanitizeText(raw.deviceName, 60),
          customerName: raw.customerName ? sanitizeText(raw.customerName, 60) : undefined,
          customerPhone: raw.customerPhone ? sanitizeText(raw.customerPhone, 20) : undefined,
          hourlyRate: sanitizeMoney(raw.hourlyRate, 0, 50_000),
          discount: sanitizeMoney(raw.discount, 0, 50_000),
          paidInAdvance:
            raw.paidInAdvance === undefined || raw.paidInAdvance === null
              ? undefined
              : sanitizeMoney(raw.paidInAdvance, 0, 50_000),
          orders,
        };

        if (session.status !== 'completed' || !session.endTime) {
          return session;
        }

        const previous = existingSessions.get(session.id);
        const alreadyBooked =
          previous &&
          previous.status === 'completed' &&
          previous.endTime === session.endTime;

        if (alreadyBooked) {
          // Historical invoice: keep the recorded figures instead of rewriting them.
          return {
            ...session,
            discount: previous.discount,
            totalTimeMinutes: previous.totalTimeMinutes,
            totalTimeCost: previous.totalTimeCost,
            totalOrdersCost: previous.totalOrdersCost,
            grandTotal: previous.grandTotal,
          };
        }

        const totals = finalizeSessionTotals(session, settings);
        const claimedTotal = Number(session.grandTotal);
        if (
          Number.isFinite(claimedTotal) &&
          Math.abs(claimedTotal - totals.grandTotal) > TOTAL_TOLERANCE_EGP
        ) {
          console.warn(
            `[finance] Session ${session.id} claimed ${claimedTotal} EGP but the server computed ${totals.grandTotal} EGP. Stored value corrected.`
          );
          correctedSessionIds.push(session.id);
        }

        return { ...session, ...totals };
      });

      // Synchronize device status with sessions: free devices whose sessions are closed
      const activeDeviceIds = new Set(
        safeUpdates.sessions
          .filter((s: GameSession) => s.status === 'active')
          .map((s: GameSession) => s.deviceId)
      );
      const targetDevices = Array.isArray(safeUpdates.devices) ? safeUpdates.devices : this.state.devices;
      if (Array.isArray(targetDevices)) {
        safeUpdates.devices = targetDevices.map((d: Device) => ({
          ...d,
          status: activeDeviceIds.has(d.id) ? 'busy' : (d.status === 'maintenance' ? 'maintenance' : 'available'),
        }));
      }
    }

    // 6. Financial integrity validation on expenses
    if (Array.isArray(safeUpdates.expenses)) {
      safeUpdates.expenses = safeUpdates.expenses.map((e: Expense) => ({
        ...e,
        amount: sanitizeMoney(e.amount, 0, 1_000_000),
      }));
    }

    // 7. Settings bounds validation
    if (safeUpdates.settings) {
      safeUpdates.settings = {
        ...this.state.settings,
        ...safeUpdates.settings,
        gracePeriodMinutes: Math.max(0, Math.min(120, safeUpdates.settings.gracePeriodMinutes || 0)),
        minimumCharge: Math.max(0, Math.min(500, safeUpdates.settings.minimumCharge || 0)),
      };
    }

    this.state = {
      ...this.state,
      ...safeUpdates,
      version: (this.state.version || 0) + 1
    };

    this.persist(this.state);
    this.notify();
    return { correctedSessionIds };
  }

  public subscribe(listener: (state: LoungeServerState) => void): () => void {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  }

  private notify() {
    this.subscribers.forEach((listener) => {
      try {
        listener(this.getState('guest'));
      } catch (err) {
        console.error('Error in store listener:', err);
      }
    });
  }
}

// Attach singleton to globalThis to preserve store across hot reloads & module instances
const globalForStore = globalThis as unknown as {
  __clashCentralStore?: CentralLoungeStore;
};

export const centralStore = globalForStore.__clashCentralStore ?? new CentralLoungeStore();

if (process.env.NODE_ENV !== 'production') {
  globalForStore.__clashCentralStore = centralStore;
}
