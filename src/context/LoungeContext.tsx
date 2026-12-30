'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { usePathname } from 'next/navigation';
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
  PlayMode,
  SessionType,
  SessionOrderItem,
  LoungeSettings,
  UserRole,
  AuthSettings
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
} from '../lib/mockData';
import { 
  calculateSessionLiveStats, 
  playSound, 
  defaultLoungeSettings, 
  defaultAuthSettings,
  finalizeSessionTotals,
  computeShiftTotals,
  sessionPriceAtOpen
} from '../lib/calculations';
import {
  sanitizeMoney,
  sanitizeQuantity,
  sanitizeDiscount,
  sanitizeExpenseInput,
  sanitizeShiftCash,
  sanitizeText,
  sanitizePhone
} from '../lib/financialSecurity';

export type SyncStatus = 'synced' | 'syncing' | 'offline';

interface LoungeContextType {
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
  updateSettings: (newSettings: Partial<LoungeSettings>) => void;

  
  // Auth & Roles
  currentRole: UserRole;
  authSettings: AuthSettings;
  login: (password: string) => Promise<{ success: boolean; role?: UserRole; error?: string }>;
  logout: () => Promise<void>;
  updateAdminPassword: (newPassword: string) => Promise<boolean>;
  updateITPassword: (newPassword: string) => Promise<boolean>;
  
  // Offline-First & Sync Status
  syncStatus: SyncStatus;
  isOnline: boolean;
  forceSync: () => Promise<void>;
  syncWarning: string | null;

  // Actions
  startSession: (params: {
    deviceId: string;
    mode: PlayMode;
    sessionType: SessionType;
    plannedMinutes?: number;
    customerName?: string;
    customerPhone?: string;
    /** Full session price already collected when the session opens. */
    paidInAdvance?: number;
  }) => void;
  
  endSession: (params: {
    sessionId: string;
    discount?: number;
    paymentMethod?: 'cash' | 'card' | 'vodafone_cash';
  }) => GameSession | undefined;

  addOrderToSession: (sessionId: string, menuItemId: string, quantity: number) => void;
  removeOrderFromSession: (sessionId: string, orderItemId: string) => void;
  
  transferSession: (sessionId: string, targetDeviceId: string) => void;
  /** Records the deposit on a session that is already running. */
  recordPaidInAdvance: (sessionId: string) => void;
  /** Adds minutes to a fixed session at the rate already locked on it. */
  extendSession: (sessionId: string, minutes: number) => void;
  
  // Quick Cafe Sale (Takeaway)
  quickCafeSale: (
    items: { menuItemId: string; quantity: number }[],
    customerName?: string,
    paymentMethod?: 'cash' | 'card' | 'vodafone_cash'
  ) => void;

  // Management
  addExpense: (expense: Omit<Expense, 'id' | 'date'>) => void;
  /** Remove a logged expense. The server records the deletion in the audit log. */
  deleteExpense: (expenseId: string) => void;
  /** Remove a closed invoice. The server records the deletion in the audit log. */
  deleteInvoice: (sessionId: string) => void;
  updateDeviceRates: (deviceId: string, single: number, multi: number) => void;
  updateDeviceGames: (deviceId: string, gameIds: string[]) => void;
  addDevice: (device: Omit<Device, 'id' | 'status'>) => void;
  updateDevice: (deviceId: string, updates: Partial<Device>) => void;
  deleteDevice: (deviceId: string) => void;
  addGame: (game: Omit<Game, 'id'>) => void;
  deleteGame: (gameId: string) => void;
  addMenuItem: (item: Omit<MenuItem, 'id'>) => void;
  deleteMenuItem: (itemId: string) => void;
  
  // Shift
  closeShift: (actualClosingCash: number) => void;
  openNewShift: (startingCash: number, cashierName: string) => void;

  // Maintenance
  addMaintenanceLog: (item: Omit<MaintenanceItem, 'id' | 'createdAt'>) => void;
  resolveMaintenanceLog: (id: string) => void;

  // Tournaments
  addTournamentParticipant: (tournamentId: string, name: string, phone: string) => void;
  removeTournamentParticipant: (tournamentId: string, participantId: string) => void;
  addTournament: (tournament: {
    title: string;
    game: string;
    date: string;
    entryFee: number;
    prizePool: string;
    maxParticipants?: number;
    status?: Tournament['status'];
  }) => void;
  updateTournamentStatus: (tournamentId: string, status: Tournament['status']) => void;
  deleteTournament: (tournamentId: string) => void;

  // Customers & loyalty points
  addCustomer: (name: string, phone: string) => void;
  adjustCustomerPoints: (customerId: string, delta: number) => void;

  // Helpers
  getActiveSessionForDevice: (deviceId: string) => GameSession | undefined;
  downloadBackupJSON: () => void;
}

const LoungeContext = createContext<LoungeContextType | undefined>(undefined);

/**
 * The fields a write can carry. Used to tell a server snapshot echoing back
 * through the state (no work to do) from a real edit that happened to land in
 * the same tick (which must still be saved).
 */
const SYNCED_KEYS = [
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
] as const;

function sameAsSynced(payload: any, synced: any): boolean {
  if (!payload || !synced) return false;
  return SYNCED_KEYS.every((key) => JSON.stringify(payload[key] ?? null) === JSON.stringify(synced[key] ?? null));
}

const STORAGE_KEY = 'playstation_lounge_state_prod_v1';
const COMPLETED_SESSIONS_KEY = 'clash_locally_completed_sessions_v1';
const RESET_EPOCH_KEY = 'clash_reset_epoch_v1';

/**
 * The customer screens keep their own copies.
 *
 * They are the same origin as the till, so sharing one storage key meant a
 * player screen and the cashier app overwrote each other's state: the guest
 * copy (no money, no orders, no names) landed where the till reads from, and
 * the next write put it on the server. Separate keys, and the customer view
 * never writes at all.
 */
const CUSTOMER_STORAGE_KEY = 'clash_customer_view_v1';
const CUSTOMER_COMPLETED_KEY = 'clash_customer_completed_v1';
const CUSTOMER_EPOCH_KEY = 'clash_customer_epoch_v1';
const AUTH_TOKEN_KEY = 'clash_auth_token';
const AUTH_ROLE_KEY = 'clash_auth_role';

/**
 * The token this device signs in with, sent on every state read too.
 *
 * A read without it is answered for a guest: the shop without its money, its
 * orders or its customer names. Caching that copy is how a closed bill used to
 * get erased on the next write, so the read now says who is asking.
 */
function authHeaders(): Record<string, string> | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    return token ? { Authorization: `Bearer ${token}` } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Drop every cached copy of the lounge state from this browser. Used right
 * after an IT reset so the next load cannot show the deleted numbers again.
 */
export function clearLocalLoungeCache() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(COMPLETED_SESSIONS_KEY);
  } catch {}
}

export const LoungeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  /** The player-facing screens: read-only, guest data, their own storage. */
  const isCustomerView = !!pathname && (pathname === '/' || pathname.startsWith('/customer'));
  const keys = useMemo(
    () =>
      isCustomerView
        ? { state: CUSTOMER_STORAGE_KEY, completed: CUSTOMER_COMPLETED_KEY, epoch: CUSTOMER_EPOCH_KEY }
        : { state: STORAGE_KEY, completed: COMPLETED_SESSIONS_KEY, epoch: RESET_EPOCH_KEY },
    [isCustomerView]
  );

  const [devices, setDevices] = useState<Device[]>(initialDevices);
  const [games, setGames] = useState<Game[]>(initialGames);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initialMenuItems);
  const [sessions, setSessions] = useState<GameSession[]>(initialSessions);
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [customers, setCustomers] = useState<CustomerLoyalty[]>(initialCustomers);
  const [maintenance, setMaintenance] = useState<MaintenanceItem[]>(initialMaintenance);
  const [tournaments, setTournaments] = useState<Tournament[]>(initialTournaments);
  const [currentShift, setCurrentShift] = useState<Shift>(initialShift);
  const [settings, setSettings] = useState<LoungeSettings>(defaultLoungeSettings);
  const [authSettings, setAuthSettings] = useState<AuthSettings>(defaultAuthSettings);
  const [currentRole, setCurrentRole] = useState<UserRole>('guest');
  const [isLoaded, setIsLoaded] = useState(false);

  // Sync state & network status
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  // Refs for race-condition prevention and stomping defense
  const isIncomingUpdate = useRef(false);
  // Last state the server acknowledged, and the version it came with. Writes
  // send only the difference, so two devices editing different fields both land.
  const lastSyncedRef = useRef<any>(null);
  const serverVersionRef = useRef(0);
  // False until a snapshot that came from the server has been adopted. The UI
  // stays locked before that: a cache that is older than the server must never
  // be editable, because a write built on it deletes whatever the cache lacks.
  const hydratedRef = useRef(false);
  // Rows this browser created and the server has not acknowledged yet. The
  // server's list is otherwise authoritative: a row that is gone from it was
  // deleted somewhere, and keeping the local copy alive is what made a deleted
  // expense come back a moment later.
  const pendingCreateRef = useRef<{ expenses: Set<string>; sessions: Set<string> }>({
    expenses: new Set<string>(),
    sessions: new Set<string>(),
  });
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const completedSessionsRef = useRef<Set<string>>(new Set());
  // The reset epoch this browser knows about. A newer one from the server means
  // the data it is holding was deleted on purpose.
  const resetEpochRef = useRef<number>(0);
  const hasPendingChangesRef = useRef(false);
  const lastMutationTimeRef = useRef(0);
  // Counts local mutations so a push only clears the pending flag when nothing
  // newer was typed while that request was in flight.
  const mutationSeqRef = useRef(0);
  const syncDebounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Keep a live reference to current sessions for synchronous checks
  const sessionsRef = useRef<GameSession[]>(initialSessions);
  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  // Keep a live reference to current devices
  const devicesRef = useRef<Device[]>(initialDevices);
  useEffect(() => {
    devicesRef.current = devices;
  }, [devices]);

  // 1. Initial Local-First Eager Load (Synchronous from Disk before any Network call)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);

    // Read stored completed sessions set to prevent resurrection of closed sessions
    try {
      const savedCompleted = localStorage.getItem(keys.completed);
      if (savedCompleted) {
        const ids: string[] = JSON.parse(savedCompleted);
        if (Array.isArray(ids)) {
          ids.forEach((id) => completedSessionsRef.current.add(id));
        }
      }
    } catch {}

    // Read cached state immediately
    try {
      const cached = localStorage.getItem(keys.state);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.devices) && parsed.devices.length > 0) setDevices(parsed.devices);
          if (Array.isArray(parsed.games)) setGames(parsed.games);
          if (Array.isArray(parsed.menuItems)) setMenuItems(parsed.menuItems);
          if (Array.isArray(parsed.sessions)) {
            // Apply completed sessions filter
            const safeSessions = parsed.sessions.map((s: GameSession) => {
              if (completedSessionsRef.current.has(s.id) && s.status === 'active') {
                return { ...s, status: 'completed' as const };
              }
              return s;
            });
            setSessions(safeSessions);
          }
          if (Array.isArray(parsed.expenses)) setExpenses(parsed.expenses);
          if (Array.isArray(parsed.customers)) setCustomers(parsed.customers);
          if (Array.isArray(parsed.maintenance)) setMaintenance(parsed.maintenance);
          if (Array.isArray(parsed.tournaments)) setTournaments(parsed.tournaments);
          if (parsed.currentShift) setCurrentShift(parsed.currentShift);
          if (parsed.settings) setSettings(parsed.settings);
          if (parsed.auth) setAuthSettings(parsed.auth);

          // The cache is the baseline for the first diff. Without this, the
          // render that loads the cache is compared against a newer server
          // snapshot, and everything the cache is missing (a whole menu that
          // had not loaded yet) is sent to the server as a deletion.
          lastSyncedRef.current = {
            devices: parsed.devices || [],
            games: parsed.games || [],
            menuItems: parsed.menuItems || [],
            sessions: parsed.sessions || [],
            expenses: parsed.expenses || [],
            customers: parsed.customers || [],
            maintenance: parsed.maintenance || [],
            tournaments: parsed.tournaments || [],
            settings: parsed.settings,
            currentShift: parsed.currentShift,
          };
        }
      }
    } catch (e) {
      console.warn('[Offline-First] Local cache parse warning:', e);
    }

    // Read the reset epoch this browser last saw
    try {
      const savedEpoch = Number(localStorage.getItem(keys.epoch) || '0');
      if (Number.isFinite(savedEpoch) && savedEpoch > 0) resetEpochRef.current = savedEpoch;
    } catch {}

    // Read cached role
    try {
      const savedRole = localStorage.getItem(AUTH_ROLE_KEY) as UserRole;
      if (savedRole === 'admin' || savedRole === 'it') {
        setCurrentRole(savedRole);
      }
    } catch {}

    // Loading the cache is not enough to start: the overlay stays up until the
    // first server snapshot lands, or until the fetch fails and the shop is
    // genuinely offline.

    // Listen to network status
    const handleOnline = () => {
      setIsOnline(true);
      if (hasPendingChangesRef.current) {
        debouncedPushToServer();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 2. Validate session against server on mount
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch('/api/auth/me', { headers, credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated && (data.role === 'admin' || data.role === 'it')) {
          setCurrentRole(data.role);
          try {
            localStorage.setItem(AUTH_ROLE_KEY, data.role);
          } catch {}
        } else {
          // If server says guest, but we are offline, preserve saved role
          if (navigator.onLine) {
            setCurrentRole('guest');
            try {
              localStorage.removeItem(AUTH_ROLE_KEY);
              localStorage.removeItem(AUTH_TOKEN_KEY);
            } catch {}
          }
        }
      })
      .catch(() => {
        // Network offline: preserve local role
      });
  }, []);

  // 4. Construct live state payload
  const getCurrentPayload = useCallback(() => {
    return {
      devices,
      games,
      menuItems,
      sessions,
      expenses,
      customers,
      maintenance,
      tournaments,
      currentShift,
      settings,
      _updatedAt: Date.now(),
    };
  }, [devices, games, menuItems, sessions, expenses, customers, maintenance, tournaments, currentShift, settings]);

  // 5. Server Push Engine (With Retry & Offline Support)
  const buildPatch = useCallback((prev: any, next: any) => {
    const KEYED = ['devices', 'games', 'menuItems', 'sessions', 'expenses', 'customers', 'maintenance', 'tournaments'];
    const patch: any = {};
    const deleted: any = {};

    for (const key of KEYED) {
      const before: any[] = Array.isArray(prev?.[key]) ? prev[key] : [];
      const after: any[] = Array.isArray(next?.[key]) ? next[key] : [];
      const beforeMap = new Map(before.map((item: any) => [item.id, JSON.stringify(item)]));
      const changed = after.filter((item: any) => beforeMap.get(item.id) !== JSON.stringify(item));
      const afterIds = new Set(after.map((item: any) => item.id));
      const removed = before.filter((item: any) => !afterIds.has(item.id)).map((item: any) => item.id);
      if (changed.length) patch[key] = changed;
      if (removed.length) deleted[key] = removed;
    }

    if (JSON.stringify(prev?.settings) !== JSON.stringify(next?.settings)) patch.settings = next?.settings;
    if (JSON.stringify(prev?.currentShift) !== JSON.stringify(next?.currentShift)) patch.currentShift = next?.currentShift;
    if (Object.keys(deleted).length) patch.deleted = deleted;

    return patch;
  }, []);

  // The snapshot applier, reachable from the push engine defined above it.
  const applyServerStateRef = useRef<(incoming: any, authoritativeSessionIds?: string[]) => void>(() => {});

  /** Pull the current state from the server right now (used after a refusal). */
  const resyncFromServer = useCallback(async () => {
    try {
      const res = await fetch('/api/lounge', {
        credentials: 'include',
        cache: 'no-store',
        headers: isCustomerView ? undefined : authHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data) applyServerStateRef.current(data);
    } catch {}
  }, []);

  const pushToServer = useCallback(async (customPayload?: any) => {
    // A customer screen shows the shop; it never changes it.
    if (isCustomerView) return;
    const payload = customPayload || getCurrentPayload();
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    const seqAtStart = mutationSeqRef.current;

    try {
      setSyncStatus('syncing');
      const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const patch = buildPatch(lastSyncedRef.current, payload);

      // Never send deletions for a collection this browser has not loaded yet:
      // an empty list there means "not synced", not "the owner deleted it".
      //
      // The baseline decides that, not the payload. Testing the payload alone
      // dropped the deletion of the last row in a collection: deleting the only
      // expense left an empty list, the deletion was thrown away, no request was
      // sent, and the row came back on the next snapshot as if nothing happened.
      if (patch.deleted) {
        for (const key of Object.keys(patch.deleted)) {
          const localCount = Array.isArray((payload as any)[key]) ? (payload as any)[key].length : 0;
          const synced = lastSyncedRef.current?.[key];
          const syncedCount = Array.isArray(synced) ? synced.length : 0;
          if (localCount === 0 && syncedCount === 0) delete (patch.deleted as any)[key];
        }
        if (Object.keys(patch.deleted).length === 0) delete patch.deleted;
      }

      // Nothing actually changed (a re-render, a poll echo): do not write.
      if (Object.keys(patch).length === 0) {
        setSyncStatus('synced');
        hasPendingChangesRef.current = false;
        return;
      }

      const res = await fetch('/api/lounge', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          patch,
          baseVersion: serverVersionRef.current,
          resetEpoch: resetEpochRef.current,
        }),
      });

      if (res.ok) {
        const body = await res.json().catch(() => null);
        if (body && typeof body.version === 'number') {
          serverVersionRef.current = body.version;
        }
        lastSyncedRef.current = payload;
        pendingCreateRef.current.expenses.clear();
        pendingCreateRef.current.sessions.clear();
        setSyncWarning(null);
        setSyncStatus('synced');
        // Anything typed while this request was in flight still has to go out,
        // so the pending flag only clears when the sequence has not moved.
        if (mutationSeqRef.current === seqAtStart) hasPendingChangesRef.current = false;
      } else if (res.status === 409) {
        // The server recomputed a closed bill and did not accept the total that
        // was sent. The record is saved with the server's figures, so adopt them
        // instead of pushing the same numbers again.
        const data = await res.json().catch(() => null);
        if (data && data.code === 'STALE_RESET_EPOCH') {
          // This device was holding rows the reset deleted. Drop them and adopt
          // the server state instead of pushing the old numbers again.
          hasPendingChangesRef.current = false;
          if (data.state) applyServerStateRef.current(data.state);
          setSyncStatus('synced');
          return;
        }
        if (data && data.code === 'STALE_CLIENT') {
          // Another device saved a newer version, so this browser's rows are
          // older than the store. The write was refused outright: adopt the
          // newer state and say so, instead of pushing the old rows again.
          hasPendingChangesRef.current = false;
          if (data.state) applyServerStateRef.current(data.state);
          setSyncWarning(
            'حد تاني حفظ قبلك، فآخر تعديل من الجهاز ده ما اتحفظش. التعديل اللي بعده بيمشي عادي.'
          );
          setSyncStatus('synced');
          return;
        }
        if (data && data.code === 'TOTAL_MISMATCH_CORRECTED' && data.state) {
          applyServerStateRef.current(data.state, data.correctedSessionIds || []);
          setSyncWarning(
            'السيرفر أعاد حساب فواتير مقفولة وصحّح الإجمالي. راجع آخر الفواتير في الحسابات.'
          );
          setSyncStatus('synced');
          hasPendingChangesRef.current = false;
          return;
        }
        setSyncStatus('offline');
      } else if (res.status === 401) {
        // Staff credentials needed or expired; keep local data safe
        setSyncWarning('الجهاز مش مسجل دخول أو الجلسة انتهت، فالتعديل ما اتحفظش. سجّل الدخول تاني.');
        setSyncStatus('offline');
        resyncFromServer();
      } else {
        // Never fail silently: the row would look saved while the server never
        // got it, and the next snapshot would quietly put it back.
        const data = await res.json().catch(() => null);
        const reason = (data && (data.error || data.message)) || `HTTP ${res.status}`;
        setSyncWarning(`التعديل ما اتحفظش على السيرفر: ${reason}`);
        setSyncStatus('offline');
        resyncFromServer();
      }
    } catch {
      setSyncStatus('offline');
    }
  }, [getCurrentPayload, buildPatch, resyncFromServer]);

  // A refusal is worth a glance, not a permanent bar across the till: the note
  // clears itself, and the cashier can dismiss it sooner.
  useEffect(() => {
    if (!syncWarning) return;
    const timer = setTimeout(() => setSyncWarning(null), 12000);
    return () => clearTimeout(timer);
  }, [syncWarning]);

  // 6. Debounced Push Worker (Batches multiple quick local mutations)
  const debouncedPushToServer = useCallback((customPayload?: any) => {
    if (syncDebounceTimerRef.current) {
      clearTimeout(syncDebounceTimerRef.current);
    }
    syncDebounceTimerRef.current = setTimeout(() => {
      pushToServer(customPayload);
    }, 400);
  }, [pushToServer]);

  // 7. Force manual sync on demand
  const forceSync = useCallback(async () => {
    await pushToServer();
  }, [pushToServer]);

  // 8. Smart Server State Merger (Never stomps on local mutations)
  const applyServerState = useCallback((incoming: any, authoritativeSessionIds?: string[]) => {
    if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.devices)) return;

    // Stale snapshot guard. The 12s poll, the SSE stream and cross-tab
    // broadcasts can all deliver the same snapshot, and one can arrive after a
    // newer one. Applying an older snapshot is what made the shift card flip
    // between "open" and "closed" and made fresh menu items blink out.
    const hasServerVersion = typeof incoming.version === 'number';
    // The very first snapshot is adopted whatever version it carries: the cache
    // the browser booted with proves nothing about where the store is now.
    const isFirstSnapshot = hasServerVersion && !hydratedRef.current;
    if (!isFirstSnapshot && hasServerVersion && incoming.version < serverVersionRef.current) {
      return;
    }
    if (hasServerVersion) hydratedRef.current = true;

    // --- RESET EPOCH (CRITICAL) ---
    // An IT reset deleted the sessions, invoices, expenses and loyalty history
    // on the server. Merging the server snapshot into this browser's cache is
    // what kept the old numbers alive (and pushed them back into the database),
    // so a newer epoch throws the local copy away and adopts the server state.
    const incomingEpoch = typeof incoming.resetEpoch === 'number' ? incoming.resetEpoch : 0;
    // A newer reset epoch means the rows this browser holds were deleted on
    // purpose. The first snapshot after a load is treated the same way: the
    // server's state replaces whatever the cache had, instead of being merged
    // into it, so a device that was closed while the shop changed shows the
    // shop as it is now — not the numbers it remembers.
    if (incomingEpoch > resetEpochRef.current || isFirstSnapshot) {
      resetEpochRef.current = Math.max(resetEpochRef.current, incomingEpoch);
      try {
        localStorage.setItem(keys.epoch, String(incomingEpoch));
      } catch {}

      completedSessionsRef.current.clear();
      try {
        localStorage.removeItem(keys.completed);
      } catch {}

      isIncomingUpdate.current = true;

      const freshSessions: GameSession[] = Array.isArray(incoming.sessions) ? incoming.sessions : [];
      const freshExpenses: Expense[] = Array.isArray(incoming.expenses) ? incoming.expenses : [];
      sessionsRef.current = freshSessions;
      setSessions(freshSessions);
      setExpenses(freshExpenses);
      if (Array.isArray(incoming.customers)) setCustomers(incoming.customers);
      if (Array.isArray(incoming.maintenance)) setMaintenance(incoming.maintenance);
      if (Array.isArray(incoming.tournaments)) setTournaments(incoming.tournaments);
      if (Array.isArray(incoming.games)) setGames(incoming.games);
      if (Array.isArray(incoming.menuItems)) setMenuItems(incoming.menuItems);
      if (Array.isArray(incoming.devices) && incoming.devices.length > 0) {
        devicesRef.current = incoming.devices;
        setDevices(incoming.devices);
      }
      if (incoming.currentShift) setCurrentShift(incoming.currentShift);
      if (incoming.settings) setSettings(incoming.settings);
      if (typeof incoming.version === 'number') {
        serverVersionRef.current = Math.max(serverVersionRef.current, incoming.version);
      }

      const freshPayload = {
        devices: incoming.devices || devicesRef.current,
        games: incoming.games || [],
        menuItems: incoming.menuItems || [],
        sessions: freshSessions,
        expenses: freshExpenses,
        customers: incoming.customers || [],
        maintenance: incoming.maintenance || [],
        tournaments: incoming.tournaments || [],
        currentShift: incoming.currentShift,
        settings: incoming.settings,
      };
      lastSyncedRef.current = freshPayload;
      hasPendingChangesRef.current = false;
      try {
        localStorage.setItem(
          keys.state,
          JSON.stringify({ ...freshPayload, _updatedAt: Date.now() })
        );
      } catch {}

      setSyncStatus('synced');
      setIsLoaded(true);
      return;
    }

    // Protection: local changes that have not reached the server yet are never
    // overwritten by a snapshot that does not contain them.
    const isRecentlyMutated = hasPendingChangesRef.current && (Date.now() - lastMutationTimeRef.current < 10000);

    isIncomingUpdate.current = true;

    // --- SESSIONS MERGE (CRITICAL) ---
    // Rule: Once a session is completed locally, an incoming server 'active' status MUST NEVER revert it back to active!
    setSessions((prevSessions) => {
      if (!Array.isArray(incoming.sessions)) return prevSessions;

      const localMap = new Map<string, GameSession>();
      prevSessions.forEach((s) => localMap.set(s.id, s));

      const mergedMap = new Map<string, GameSession>();

      // Keep all local sessions first
      prevSessions.forEach((s) => {
        mergedMap.set(s.id, s);
      });

      // Integrate server sessions
      incoming.sessions.forEach((srvSession: GameSession) => {
        // A session the server had to correct wins over the local copy.
        if (authoritativeSessionIds && authoritativeSessionIds.includes(srvSession.id)) {
          mergedMap.set(srvSession.id, srvSession);
          return;
        }

        const locSession = localMap.get(srvSession.id);
        const isLocallyCompleted = completedSessionsRef.current.has(srvSession.id) || (locSession && locSession.status === 'completed');

        if (!locSession) {
          // Session only on server
          if (!completedSessionsRef.current.has(srvSession.id)) {
            mergedMap.set(srvSession.id, srvSession);
          }
        } else {
          // Session in both
          if (isLocallyCompleted) {
            // Keep local completed session! Do NOT resurrect as active!
            // The console's name comes from the server: a screen renamed to
            // Arabic must read the same in the history on every device, while
            // the local completion still stands.
            mergedMap.set(srvSession.id, {
              ...locSession,
              deviceName: srvSession.deviceName || locSession.deviceName,
            });
          } else if (srvSession.status === 'completed') {
            // Server completed it, accept completed
            mergedMap.set(srvSession.id, srvSession);
          } else {
            // Both active: merge orders
            const locOrderIds = new Set(locSession.orders.map((o) => o.id));
            const extraOrders = (srvSession.orders || []).filter((o) => !locOrderIds.has(o.id));
            mergedMap.set(srvSession.id, {
              ...locSession,
              orders: [...locSession.orders, ...extraOrders],
            });
          }
        }
      });

      // Same rule for sessions: a session the server no longer has was deleted,
      // unless this browser created it and has not managed to send it yet.
      const serverSessionIds = new Set((incoming.sessions || []).map((x: GameSession) => x.id));
      const finalSessions = Array.from(mergedMap.values()).filter(
        (x) => serverSessionIds.has(x.id) || pendingCreateRef.current.sessions.has(x.id)
      );
      sessionsRef.current = finalSessions;
      return finalSessions;
    });

    // --- DEVICES MERGE ---
    // Rule: Derive device status strictly from merged sessions: If no active session exists for device, it MUST be available!
    setDevices((prevDevices) => {
      const baseDevices = Array.isArray(incoming.devices) && incoming.devices.length > 0 ? incoming.devices : prevDevices;
      const activeDeviceIds = new Set(
        sessionsRef.current
          .filter((s) => s.status === 'active' && !completedSessionsRef.current.has(s.id))
          .map((s) => s.deviceId)
      );

      const finalDevices = baseDevices.map((d: Device) => ({
        ...d,
        status: activeDeviceIds.has(d.id) ? 'busy' : (d.status === 'maintenance' ? 'maintenance' : 'available'),
      }));
      devicesRef.current = finalDevices;
      return finalDevices;
    });

    // --- EXPENSES MERGE ---
    setExpenses((prevExp) => {
      if (!Array.isArray(incoming.expenses)) return prevExp;
      // The server's list is the truth. A local row it does not have is either
      // still waiting to be sent, or was deleted (here or on another device) —
      // keeping it is what brought a deleted expense back a second later.
      const serverIds = new Set(incoming.expenses.map((e: Expense) => e.id));
      const stillPending = prevExp.filter(
        (e) => !serverIds.has(e.id) && pendingCreateRef.current.expenses.has(e.id)
      );
      return [...incoming.expenses, ...stillPending];
    });

    // Non-conflicting entities
    if (!isRecentlyMutated) {
      if (Array.isArray(incoming.games)) setGames(incoming.games);
      if (Array.isArray(incoming.menuItems)) setMenuItems(incoming.menuItems);
      if (Array.isArray(incoming.customers)) setCustomers(incoming.customers);
      if (Array.isArray(incoming.maintenance)) setMaintenance(incoming.maintenance);
      if (Array.isArray(incoming.tournaments)) setTournaments(incoming.tournaments);
      if (incoming.currentShift) {
        setCurrentShift((prev) => {
          const next = incoming.currentShift;
          // A shift that was closed locally never re-opens because an older
          // snapshot says it is still open.
          const sameShift = (prev.openedAt || '') >= (next.openedAt || '');
          if (prev.status === 'closed' && next.status === 'open' && sameShift) return prev;
          return next;
        });
      }
      if (incoming.settings) setSettings(incoming.settings);
    }

    setIsLoaded(true);

    // Update local storage with safe merged state
    try {
      lastSyncedRef.current = {
        devices: incoming.devices || [],
        games: incoming.games || [],
        menuItems: incoming.menuItems || [],
        sessions: incoming.sessions || [],
        expenses: incoming.expenses || [],
        customers: incoming.customers || [],
        maintenance: incoming.maintenance || [],
        tournaments: incoming.tournaments || [],
        settings: incoming.settings || undefined,
        currentShift: incoming.currentShift || undefined,
      };
      if (typeof incoming.version === 'number') {
        serverVersionRef.current = Math.max(serverVersionRef.current, incoming.version);
      }

      const mergedPayload = {
        devices: devicesRef.current,
        games: incoming.games || games,
        menuItems: incoming.menuItems || menuItems,
        sessions: sessionsRef.current,
        expenses: incoming.expenses || expenses,
        customers: incoming.customers || customers,
        maintenance: incoming.maintenance || maintenance,
        tournaments: incoming.tournaments || tournaments,
        currentShift: incoming.currentShift || currentShift,
        settings: incoming.settings || settings,
        auth: undefined,
        _updatedAt: Date.now(),
      };
      localStorage.setItem(keys.state, JSON.stringify(mergedPayload));
    } catch {}
  }, [authSettings, currentShift, customers, expenses, games, maintenance, menuItems, settings, tournaments]);

  useEffect(() => {
    applyServerStateRef.current = applyServerState;
  }, [applyServerState]);

  // 9. Sync & Event Source Initialization
  useEffect(() => {
    let versionTimer: ReturnType<typeof setInterval> | null = null;
    let onVisibilityChange: (() => void) | null = null;
    let lastVersion = -1;
    let lastEpoch = -1;
    let lastFullAt = Date.now();

    // Cross-tab broadcast synchronization
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const bc = new BroadcastChannel('clash_realtime_sync');
        bc.onmessage = (event) => {
          if (event.data) {
            applyServerStateRef.current(event.data);
          }
        };
        broadcastChannelRef.current = bc;
      } catch {}
    }

    // Initial server fetch, before anything is editable. The cached copy is
    // only a fallback for a shop that is really offline.
    const bootController = new AbortController();
    const bootTimeout = setTimeout(() => bootController.abort(), 8000);
    fetch('/api/lounge', {
      credentials: 'include',
      cache: 'no-store',
      signal: bootController.signal,
      headers: isCustomerView ? undefined : authHeaders(),
    })
      .then((res) => res.json())
      .then((data) => {
        applyServerStateRef.current(data);
        // The first answer is the baseline the version check compares against.
        lastVersion = Number(data?.version ?? -1);
        lastEpoch = Number(data?.resetEpoch ?? -1);
        lastFullAt = Date.now();
      })
      .catch(() => {
        // The server could not be reached: the cashier keeps working on the
        // cache and the writes go out when the connection is back.
        setSyncStatus('offline');
        hydratedRef.current = true;
        setIsLoaded(true);
      })
      .finally(() => clearTimeout(bootTimeout));

    // Live updates without a stream and without a busy poll.
    //
    // An open EventSource cannot see changes made on another serverless instance
    // (the store's subscribers only know this process), so it was never the real
    // live path: the 12-second poll was. Both are replaced by asking for the
    // version counter, a few bytes, and pulling the whole state only when it
    // moved. Nothing runs while the tab is hidden: a backgrounded phone must not
    // keep the shop's function alive all night.
    const pullState = () =>
      fetch('/api/lounge', {
        credentials: 'include',
        cache: 'no-store',
        headers: isCustomerView ? undefined : authHeaders(),
      })
        .then((res) => res.json())
        .then((data) => {
          applyServerStateRef.current(data);
          lastVersion = Number(data?.version ?? -1);
          lastEpoch = Number(data?.resetEpoch ?? -1);
          lastFullAt = Date.now();
          // The other tabs on this device get it from here, not from the server.
          try {
            broadcastChannelRef.current?.postMessage(data);
          } catch {
            /* no channel in this browser */
          }
          return data;
        })
        .catch(() => {
          setSyncStatus('offline');
          return null;
        });

    const checkVersion = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const token = isCustomerView ? null : localStorage.getItem(AUTH_TOKEN_KEY);
      fetch('/api/lounge/version', {
        credentials: 'include',
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      })
        .then((res) => res.json())
        .then((info) => {
          const moved =
            Number(info?.version) !== lastVersion ||
            Number(info?.resetEpoch ?? 0) !== (lastEpoch < 0 ? 0 : lastEpoch);
          // A full refresh every five minutes anyway, so a lost counter cannot
          // leave a tab showing a different shop forever.
          if (moved || Date.now() - lastFullAt > 5 * 60_000) {
            void pullState();
          }
        })
        .catch(() => setSyncStatus('offline'));
    };

    // Only one tab on a device talks to the server. The rest read what it
    // broadcasts, so five open tabs cost the same as one.
    const tabId = Math.random().toString(36).slice(2);
    const LEADER_KEY = 'clash_sync_leader';
    const claimLeader = () => {
      try {
        const now = Date.now();
        const raw = localStorage.getItem(LEADER_KEY);
        const lease = raw ? JSON.parse(raw) : null;
        if (!lease || lease.id === tabId || !lease.until || lease.until < now) {
          localStorage.setItem(LEADER_KEY, JSON.stringify({ id: tabId, until: now + 70_000 }));
          return true;
        }
        return false;
      } catch {
        return true;
      }
    };

    const guardedCheck = () => {
      if (!claimLeader()) return;
      checkVersion();
    };

    versionTimer = setInterval(guardedCheck, 30000);
    onVisibilityChange = () => {
      if (document.visibilityState === 'visible') guardedCheck();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (versionTimer) clearInterval(versionTimer);
      if (onVisibilityChange) document.removeEventListener('visibilitychange', onVisibilityChange);
      if (broadcastChannelRef.current) {
        broadcastChannelRef.current.close();
        broadcastChannelRef.current = null;
      }
    };
    // Runs once. It used to depend on the snapshot applier, whose identity
    // changes whenever a snapshot lands, so every snapshot tore down the poll
    // and the stream and fetched again: a request every few hundred
    // milliseconds, and a local edit overwritten before it could be sent.
  }, []);

  // 10. Local Mutation Observer (Synchronous Local Persistence + Cross-tab Broadcast + Debounced Server Sync)
  useEffect(() => {
    if (!isLoaded) return;

    const payload = getCurrentPayload();

    // A snapshot from the server re-renders the state; that echo is not an edit
    // and must not be pushed back. A real edit that lands in the same tick used
    // to be swallowed by a flag that ate whatever came next, so a delete made
    // right after a poll was never sent and silently came back on the next one.
    // The echo is recognised by comparing with what the server sent instead.
    if (isIncomingUpdate.current) {
      isIncomingUpdate.current = false;
      if (sameAsSynced(payload, lastSyncedRef.current)) return;
    }

    // 1. Synchronous disk write to localStorage (Guaranteed 0ms offline safety)
    try {
      localStorage.setItem(keys.state, JSON.stringify(payload));
    } catch {}

    // 2. Broadcast to other open tabs
    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.postMessage(payload);
      } catch {}
    }

    // 3. Flag unsynced mutation
    hasPendingChangesRef.current = true;
    lastMutationTimeRef.current = Date.now();
    mutationSeqRef.current += 1;

    // 4. Trigger debounced background sync
    debouncedPushToServer(payload);
  }, [devices, games, menuItems, sessions, expenses, customers, maintenance, tournaments, currentShift, settings, authSettings, isLoaded, getCurrentPayload, debouncedPushToServer]);

  // ==========================================
  // STATE ACTION METHODS
  // ==========================================

  const getActiveSessionForDevice = (deviceId: string) => {
    return sessions.find(
      (s) => s.deviceId === deviceId && s.status === 'active' && !completedSessionsRef.current.has(s.id)
    );
  };

  const startSession = ({
    deviceId,
    mode,
    sessionType,
    plannedMinutes,
    customerName,
    customerPhone,
    paidInAdvance,
  }: {
    deviceId: string;
    mode: PlayMode;
    sessionType: SessionType;
    plannedMinutes?: number;
    customerName?: string;
    customerPhone?: string;
    /** Full session price already collected when the session opens. */
    paidInAdvance?: number;
  }) => {
    const targetDevice = devices.find((d) => d.id === deviceId);
    if (!targetDevice) return;
    // A console under repair cannot take a session.
    if (targetDevice.status === 'maintenance') return;

    const rawRate = mode === 'single' ? targetDevice.hourlyRateSingle : targetDevice.hourlyRateMulti;
    const rate = sanitizeMoney(rawRate, 0, 50_000);

    const safePlannedMinutes = sessionType === 'fixed'
      ? Math.max(10, Math.min(1440, Math.floor(plannedMinutes || 60)))
      : undefined;

    const newSession: GameSession = {
      id: `sess-${Date.now()}`,
      deviceId,
      deviceName: sanitizeText(targetDevice.name, 60),
      mode,
      sessionType,
      plannedMinutes: safePlannedMinutes,
      startTime: new Date().toISOString(),
      orders: [],
      discount: 0,
      customerName: sanitizeText(customerName || 'عميل بدون اسم', 60),
      customerPhone: sanitizePhone(customerPhone),
      status: 'active',
      hourlyRate: rate,
      paidInAdvance: paidInAdvance && paidInAdvance > 0 ? sanitizeMoney(paidInAdvance, 0, 50_000) : undefined,
    };

    pendingCreateRef.current.sessions.add(newSession.id);
    setSessions((prev) => [newSession, ...prev]);
    setDevices((prev) =>
      prev.map((d) => (d.id === deviceId ? { ...d, status: 'busy' } : d))
    );

    playSound('beep');
  };

  const endSession = ({
    sessionId,
    discount = 0,
    paymentMethod = 'cash',
  }: {
    sessionId: string;
    discount?: number;
    paymentMethod?: 'cash' | 'card' | 'vodafone_cash';
  }) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (!session || session.status !== 'active') return;

    const endTime = new Date().toISOString();

    // 1. Close the bill with the same function the server re-runs later, so a
    //    cashier can close a session with no network at all and the numbers
    //    still match when the sync goes through.
    const totals = finalizeSessionTotals({ ...session, endTime, discount }, settings);

    const completedSession: GameSession = {
      ...session,
      endTime,
      status: 'completed',
      discount: totals.discount,
      totalTimeMinutes: totals.totalTimeMinutes,
      totalTimeCost: totals.totalTimeCost,
      totalOrdersCost: totals.totalOrdersCost,
      grandTotal: totals.grandTotal,
      paidInAdvance: totals.paidInAdvance || undefined,
      paymentMethod,
    };

    // 2. CRITICAL: Register in permanent local completed set to prevent server resurrection
    completedSessionsRef.current.add(sessionId);
    try {
      localStorage.setItem(
        keys.completed,
        JSON.stringify(Array.from(completedSessionsRef.current))
      );
    } catch {}

    // 3. Update local session state
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? completedSession : s))
    );

    // 4. Free device immediately
    setDevices((prev) =>
      prev.map((d) => (d.id === session.deviceId ? { ...d, status: 'available' } : d))
    );

    // 5. Loyalty points
    if (session.customerPhone) {
      const hoursPlayed = Math.max(1, Math.round(totals.totalTimeMinutes / 60));
      const earnedPoints = hoursPlayed * 10;
      setCustomers((prev) => {
        const existing = prev.find((c) => c.phone === session.customerPhone);
        if (existing) {
          return prev.map((c) =>
            c.phone === session.customerPhone
              ? {
                  ...c,
                  points: c.points + earnedPoints,
                  totalHours: c.totalHours + hoursPlayed,
                  totalSpent: c.totalSpent + totals.grandTotal,
                  lastVisit: 'النهاردة',
                }
              : c
          );
        } else {
          return [
            ...prev,
            {
              id: `cust-${Date.now()}`,
              name: session.customerName || 'Customer',
              phone: session.customerPhone!,
              points: earnedPoints,
              totalHours: hoursPlayed,
              totalSpent: totals.grandTotal,
              lastVisit: 'النهاردة',
            },
          ];
        }
      });
    }

    playSound('cash');
    return completedSession;
  };

  const addOrderToSession = (sessionId: string, menuItemId: string, quantity: number) => {
    const item = menuItems.find((m) => m.id === menuItemId);
    if (!item) return;

    const safeQty = sanitizeQuantity(quantity, 50);

    const newOrder: SessionOrderItem = {
      id: `ord-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      menuItemId,
      name: sanitizeText(item.name, 80),
      price: sanitizeMoney(item.price, 0, 50_000),
      quantity: safeQty,
      timestamp: new Date().toISOString(),
    };

    setSessions((prev) =>
      prev.map((s) => {
        if (s.id === sessionId) {
          const existingIdx = s.orders.findIndex((o) => o.menuItemId === menuItemId);
          if (existingIdx >= 0) {
            const updated = [...s.orders];
            updated[existingIdx] = {
              ...updated[existingIdx],
              quantity: updated[existingIdx].quantity + safeQty,
            };
            return { ...s, orders: updated };
          }
          return {
            ...s,
            orders: [...s.orders, newOrder],
          };
        }
        return s;
      })
    );

    playSound('beep');
  };

  const removeOrderFromSession = (sessionId: string, orderItemId: string) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id === sessionId) {
          const target = s.orders.find((o) => o.id === orderItemId);
          if (target && target.quantity > 1) {
            return {
              ...s,
              orders: s.orders.map((o) =>
                o.id === orderItemId ? { ...o, quantity: o.quantity - 1 } : o
              ),
            };
          }
          return {
            ...s,
            orders: s.orders.filter((o) => o.id !== orderItemId),
          };
        }
        return s;
      })
    );
  };


  /**
   * The customer pays after sitting down, not only before.
   *
   * For an open session there is no booked total to collect, so the deposit is
   * one hour at the rate the session was opened at; a booked session collects
   * its full price. Same rule at close: the deposit is deducted, never refunded.
   */
  const recordPaidInAdvance = (sessionId: string) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId || s.status !== 'active') return s;
        if ((s.paidInAdvance || 0) > 0) return s;
        const price = sessionPriceAtOpen(s.hourlyRate, s.sessionType, s.plannedMinutes);
        return { ...s, paidInAdvance: sanitizeMoney(price, 0, 50_000) };
      })
    );
  };

  const extendSession = (sessionId: string, minutes: number) => {
    const extra = Math.round(sanitizeMoney(minutes, 1, 600));
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId || s.status !== 'active') return s;
        if (s.sessionType !== 'fixed') return s;
        // Extend from now, not from the original plan: the extra minutes have to
        // be minutes the customer can still play, and the alarm has to clear.
        const elapsedMinutes = Math.max(0, (Date.now() - new Date(s.startTime).getTime()) / 60000);
        return { ...s, plannedMinutes: Math.ceil(elapsedMinutes) + extra };
      })
    );
  };

  const transferSession = (sessionId: string, targetDeviceId: string) => {
    const targetDev = devices.find((d) => d.id === targetDeviceId);
    const session = sessions.find((s) => s.id === sessionId);
    if (!targetDev || !session || targetDev.status === 'busy') return;

    const previousDeviceId = session.deviceId;
    const rawRate = session.mode === 'single' ? targetDev.hourlyRateSingle : targetDev.hourlyRateMulti;
    const newRate = sanitizeMoney(rawRate, 0, 50_000);

    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              deviceId: targetDeviceId,
              deviceName: targetDev.name,
              hourlyRate: newRate,
            }
          : s
      )
    );

    setDevices((prev) =>
      prev.map((d) => {
        if (d.id === previousDeviceId) return { ...d, status: 'available' };
        if (d.id === targetDeviceId) return { ...d, status: 'busy' };
        return d;
      })
    );
  };

  const quickCafeSale = (
    items: { menuItemId: string; quantity: number }[],
    customerName?: string,
    paymentMethod: 'cash' | 'card' | 'vodafone_cash' = 'cash'
  ) => {
    const orders: SessionOrderItem[] = [];
    let total = 0;

    items.forEach((it) => {
      const m = menuItems.find((x) => x.id === it.menuItemId);
      if (m) {
        const safeQty = sanitizeQuantity(it.quantity, 50);
        const itemPrice = sanitizeMoney(m.price, 0, 50_000);
        orders.push({
          id: `ord-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          menuItemId: it.menuItemId,
          name: sanitizeText(m.name, 80),
          price: itemPrice,
          quantity: safeQty,
          timestamp: new Date().toISOString(),
        });
        total += itemPrice * safeQty;
      }
    });

    const safeTotal = Math.max(0, Math.round(total * 100) / 100);

    const takeawaySession: GameSession = {
      id: `takeaway-${Date.now()}`,
      deviceId: 'takeaway',
      deviceName: 'طلب كافيه تيك أوي',
      mode: 'single',
      sessionType: 'open',
      startTime: new Date().toISOString(),
      endTime: new Date().toISOString(),
      orders,
      discount: 0,
      customerName: sanitizeText(customerName || 'عميل تيك أوي', 60),
      status: 'completed',
      hourlyRate: 0,
      totalTimeMinutes: 0,
      totalTimeCost: 0,
      totalOrdersCost: safeTotal,
      grandTotal: safeTotal,
      paymentMethod,
    };

    setSessions((prev) => [takeawaySession, ...prev]);
    playSound('cash');
  };

  const addExpense = (expense: Omit<Expense, 'id' | 'date'>) => {
    const sanitized = sanitizeExpenseInput(expense);
    if (!sanitized) return;

    const newExp: Expense = {
      ...sanitized,
      id: `exp-${Date.now()}`,
      date: new Date().toISOString(),
    };
    pendingCreateRef.current.expenses.add(newExp.id);
    setExpenses((prev) => [newExp, ...prev]);
  };

  const deleteExpense = (expenseId: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
  };

  const deleteInvoice = (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  const updateDeviceRates = (deviceId: string, single: number, multi: number) => {
    const safeSingle = sanitizeMoney(single, 0, 50_000);
    const safeMulti = sanitizeMoney(multi, 0, 50_000);
    setDevices((prev) =>
      prev.map((d) => (d.id === deviceId ? { ...d, hourlyRateSingle: safeSingle, hourlyRateMulti: safeMulti } : d))
    );
  };

  const updateDeviceGames = (deviceId: string, gameIds: string[]) => {
    setDevices((prev) =>
      prev.map((d) => (d.id === deviceId ? { ...d, games: gameIds } : d))
    );
  };

  const addDevice = (device: Omit<Device, 'id' | 'status'>) => {
    const newDevice: Device = {
      ...device,
      name: sanitizeText(device.name, 60),
      hourlyRateSingle: sanitizeMoney(device.hourlyRateSingle, 0, 50_000),
      hourlyRateMulti: sanitizeMoney(device.hourlyRateMulti, 0, 50_000),
      id: `dev-${Date.now()}`,
      status: 'available',
    };
    setDevices((prev) => [...prev, newDevice]);
  };

  const updateDevice = (deviceId: string, updates: Partial<Device>) => {
    setDevices((prev) =>
      prev.map((d) => {
        if (d.id !== deviceId) return d;
        return {
          ...d,
          ...updates,
          hourlyRateSingle: updates.hourlyRateSingle !== undefined ? sanitizeMoney(updates.hourlyRateSingle, 0, 50_000) : d.hourlyRateSingle,
          hourlyRateMulti: updates.hourlyRateMulti !== undefined ? sanitizeMoney(updates.hourlyRateMulti, 0, 50_000) : d.hourlyRateMulti,
        };
      })
    );
  };

  const deleteDevice = (deviceId: string) => {
    setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    setSessions((prev) =>
      prev.map((s) => (s.deviceId === deviceId && s.status === 'active' ? { ...s, status: 'cancelled' } : s))
    );
  };

  const addGame = (game: Omit<Game, 'id'>) => {
    const newGame: Game = {
      ...game,
      title: sanitizeText(game.title, 80),
      id: `game-${Date.now()}`,
    };
    setGames((prev) => [...prev, newGame]);
  };

  const deleteGame = (gameId: string) => {
    setGames((prev) => prev.filter((g) => g.id !== gameId));
    setDevices((prev) =>
      prev.map((d) => ({
        ...d,
        games: d.games.filter((g) => g !== gameId),
      }))
    );
  };

  const addMenuItem = (item: Omit<MenuItem, 'id'>) => {
    const newItem: MenuItem = {
      id: `menu-${Date.now()}`,
      name: sanitizeText(item.name, 80),
      category: item.category,
      price: sanitizeMoney(item.price, 0, 50_000),
      available: true,
    };
    setMenuItems((prev) => [...prev, newItem]);
  };

  const deleteMenuItem = (itemId: string) => {
    setMenuItems((prev) => prev.filter((m) => m.id !== itemId));
  };

  const closeShift = (actualClosingCash: number) => {
    const safeActualCash = sanitizeShiftCash(actualClosingCash);
    const totals = computeShiftTotals(sessions, expenses, currentShift);
    const diff = safeActualCash - totals.expectedCash;

    setCurrentShift((prev) => ({
      ...prev,
      closedAt: new Date().toISOString(),
      actualClosingCash: safeActualCash,
      expectedCash: totals.expectedCash,
      cashDifference: diff,
      cashRevenue: totals.cashRevenue,
      cardRevenue: totals.cardRevenue,
      vodafoneCashRevenue: totals.vodafoneCashRevenue,
      cashExpenses: totals.cashExpenses,
      otherExpenses: totals.otherExpenses,
      status: 'closed',
    }));
  };

  const openNewShift = (startingCash: number, cashierName: string) => {
    const safeStarting = sanitizeShiftCash(startingCash);
    setCurrentShift({
      id: `shift-${Date.now()}`,
      openedAt: new Date().toISOString(),
      cashierName: sanitizeText(cashierName || 'Cashier', 60),
      startingCash: safeStarting,
      status: 'open',
    });
  };

  const addMaintenanceLog = (item: Omit<MaintenanceItem, 'id' | 'createdAt'>) => {
    const device = devices.find((d) => d.id === item.deviceId);
    const safeCost = sanitizeMoney(item.cost, 0, 1_000_000);

    const newLog: MaintenanceItem = {
      ...item,
      deviceName: device ? device.name : item.deviceName,
      issue: sanitizeText(item.issue, 200),
      cost: safeCost,
      id: `maint-${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0],
    };

    setMaintenance((prev) => [newLog, ...prev]);

    // The console leaves the floor while it is being repaired.
    if (device) {
      setDevices((prev) =>
        prev.map((d) => (d.id === device.id ? { ...d, status: 'maintenance' } : d))
      );
    }

    // Repair money is a real expense, recorded once when the issue is logged.
    if (safeCost > 0) {
      setExpenses((prev) => [
        {
          id: `exp-${Date.now()}`,
          title: `Maintenance - ${newLog.deviceName}`,
          category: 'maintenance',
          amount: safeCost,
          date: new Date().toISOString(),
          notes: newLog.issue,
          recordedBy: 'Maintenance',
          paymentMethod: 'cash',
        },
        ...prev,
      ]);
    }
  };

  const resolveMaintenanceLog = (id: string) => {
    const log = maintenance.find((m) => m.id === id);

    setMaintenance((prev) =>
      prev.map((m) => (m.id === id ? { ...m, status: 'repaired' } : m))
    );

    // Back on the floor, unless a session is already running on that console.
    if (log) {
      const stillBusy = sessions.some((s) => s.deviceId === log.deviceId && s.status === 'active');
      if (!stillBusy) {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === log.deviceId && d.status === 'maintenance'
              ? { ...d, status: 'available' }
              : d
          )
        );
      }
    }
  };

  const addTournamentParticipant = (tournamentId: string, name: string, phone: string) => {
    const safeName = sanitizeText(name, 60);
    const safePhone = sanitizePhone(phone);
    if (!safeName) return;

    setTournaments((prev) =>
      prev.map((t) =>
        t.id === tournamentId
          ? {
              ...t,
              participants: [
                ...t.participants,
                { id: `p-${Date.now()}`, name: safeName, phone: safePhone },
              ],
            }
          : t
      )
    );
  };

  const removeTournamentParticipant = (tournamentId: string, participantId: string) => {
    setTournaments((prev) =>
      prev.map((t) =>
        t.id === tournamentId
          ? { ...t, participants: t.participants.filter((p) => p.id !== participantId) }
          : t
      )
    );
  };

  const addTournament = (tournament: {
    title: string;
    game: string;
    date: string;
    entryFee: number;
    prizePool: string;
    maxParticipants?: number;
    status?: Tournament['status'];
  }) => {
    const title = sanitizeText(tournament.title, 80);
    if (!title) return;

    const newTournament: Tournament = {
      id: `tour-${Date.now()}`,
      title,
      game: sanitizeText(tournament.game, 60),
      date: sanitizeText(tournament.date, 40),
      entryFee: sanitizeMoney(tournament.entryFee, 0, 100_000),
      prizePool: sanitizeText(tournament.prizePool, 60),
      maxParticipants: tournament.maxParticipants
        ? Math.max(2, Math.min(512, Math.floor(tournament.maxParticipants)))
        : undefined,
      status: tournament.status || 'upcoming',
      participants: [],
    };

    setTournaments((prev) => [newTournament, ...prev]);
  };

  const updateTournamentStatus = (tournamentId: string, status: Tournament['status']) => {
    setTournaments((prev) =>
      prev.map((t) => (t.id === tournamentId ? { ...t, status } : t))
    );
  };

  const deleteTournament = (tournamentId: string) => {
    setTournaments((prev) => prev.filter((t) => t.id !== tournamentId));
  };

  const addCustomer = (name: string, phone: string) => {
    const safeName = sanitizeText(name, 60);
    const safePhone = sanitizePhone(phone);
    if (!safeName || !safePhone) return;

    setCustomers((prev) => {
      if (prev.some((c) => c.phone === safePhone)) return prev;
      return [
        ...prev,
        {
          id: `cust-${Date.now()}`,
          name: safeName,
          phone: safePhone,
          points: 0,
          totalHours: 0,
          totalSpent: 0,
          lastVisit: 'النهاردة',
        },
      ];
    });
  };

  const adjustCustomerPoints = (customerId: string, delta: number) => {
    const safeDelta = Math.trunc(Number(delta) || 0);
    if (!safeDelta) return;

    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId ? { ...c, points: Math.max(0, c.points + safeDelta) } : c
      )
    );
  };

  const updateSettings = (newSettings: Partial<LoungeSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  };

  // Auth Operations
  const login = async (password: string) => {
    if (!password) {
      return { success: false, error: 'اكتب كلمة السر.' };
    }
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCurrentRole(data.role);
        try {
          localStorage.setItem(AUTH_ROLE_KEY, data.role);
          if (data.token) {
            localStorage.setItem(AUTH_TOKEN_KEY, data.token);
          }
        } catch {}

        // Push pending mutations right away now that we are authenticated
        debouncedPushToServer();
        return { success: true, role: data.role as UserRole };
      } else {
        return { success: false, error: data.error || 'الدخول فشل.' };
      }
    } catch {
      return { success: false, error: 'مشكلة في الاتصال بسيرفر الدخول.' };
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {}
    setCurrentRole('guest');
    try {
      localStorage.removeItem(AUTH_ROLE_KEY);
      localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {}
  };

  const updateAdminPassword = async (newPassword: string) => {
    if (!newPassword || newPassword.trim().length < 3) return false;
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/auth/update-password', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ target: 'admin', newPassword: newPassword.trim() }),
      });
      const data = await res.json();
      return !!data.success;
    } catch {
      return false;
    }
  };

  const updateITPassword = async (newPassword: string) => {
    if (!newPassword || newPassword.trim().length < 3) return false;
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/auth/update-password', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ target: 'it', newPassword: newPassword.trim() }),
      });
      const data = await res.json();
      return !!data.success;
    } catch {
      return false;
    }
  };

  const downloadBackupJSON = () => {
    const backupData = {
      devices,
      games,
      menuItems,
      sessions,
      expenses,
      customers,
      maintenance,
      tournaments,
      currentShift,
      settings,
      exportedAt: new Date().toISOString(),
      version: 1,
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `clash-lounge-backup-${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <LoungeContext.Provider
      value={{
        devices,
        games,
        menuItems,
        sessions,
        expenses,
        customers,
        maintenance,
        tournaments,
        currentShift,
        settings,
        updateSettings,
        currentRole,
        authSettings,
        login,
        logout,
        updateAdminPassword,
        updateITPassword,
        syncStatus,
        isOnline,
        forceSync,
        syncWarning,
        startSession,
        endSession,
        addOrderToSession,
        removeOrderFromSession,
        transferSession,
        recordPaidInAdvance,
        extendSession,
        quickCafeSale,
        addExpense,
        deleteExpense,
        deleteInvoice,
        updateDeviceRates,
        updateDeviceGames,
        addDevice,
        updateDevice,
        deleteDevice,
        addGame,
        deleteGame,
        addMenuItem,
        deleteMenuItem,
        closeShift,
        openNewShift,
        addMaintenanceLog,
        resolveMaintenanceLog,
        addTournamentParticipant,
        removeTournamentParticipant,
        addTournament,
        updateTournamentStatus,
        deleteTournament,
        addCustomer,
        adjustCustomerPoints,
        getActiveSessionForDevice,
        downloadBackupJSON,
      }}
    >
      {children}

      {syncWarning && (
        <div
          className="fixed inset-x-2 top-2 z-[10000] flex items-start gap-2 rounded-2xl border border-amber-300/40 bg-[#2A1F08] px-3 py-2 text-[12px] font-semibold text-amber-100 shadow-lg"
          dir="rtl"
          role="status"
        >
          <span className="flex-1 leading-6">{syncWarning}</span>
          <button
            type="button"
            onClick={() => setSyncWarning(null)}
            className="shrink-0 rounded-lg border border-amber-300/30 px-2 py-1 text-[11px] text-amber-100"
          >
            تمام
          </button>
        </div>
      )}

      {!isLoaded && (
        <div
          className="fixed inset-0 z-[10001] flex flex-col items-center justify-center gap-3 bg-[#0B0B0B] text-white"
          dir="rtl"
        >
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-white" />
          <p className="text-sm">بيتم جلب أحدث نسخة من السيرفر…</p>
          <p className="text-xs text-white/50">مش هينفع تعدّل قبل ما البيانات توصل</p>
        </div>
      )}
    </LoungeContext.Provider>
  );
};

export const useLounge = () => {
  const context = useContext(LoungeContext);
  if (!context) {
    throw new Error('useLounge must be used within a LoungeProvider');
  }
  return context;
};
