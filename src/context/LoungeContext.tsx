'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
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
  AuthSettings,
  ThemeSettings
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
  defaultThemeSettings,
  applyThemeToDocument,
  finalizeSessionTotals,
  computeShiftTotals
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
  
  // Dynamic Global Theme
  theme: ThemeSettings;
  updateTheme: (newTheme: Partial<ThemeSettings>) => void;
  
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
  }) => void;
  
  endSession: (params: {
    sessionId: string;
    discount?: number;
    paymentMethod?: 'cash' | 'card' | 'vodafone_cash';
  }) => GameSession | undefined;

  addOrderToSession: (sessionId: string, menuItemId: string, quantity: number) => void;
  removeOrderFromSession: (sessionId: string, orderItemId: string) => void;
  
  transferSession: (sessionId: string, targetDeviceId: string) => void;
  
  // Quick Cafe Sale (Takeaway)
  quickCafeSale: (
    items: { menuItemId: string; quantity: number }[],
    customerName?: string,
    paymentMethod?: 'cash' | 'card' | 'vodafone_cash'
  ) => void;

  // Management
  addExpense: (expense: Omit<Expense, 'id' | 'date'>) => void;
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

const STORAGE_KEY = 'playstation_lounge_state_prod_v1';
const COMPLETED_SESSIONS_KEY = 'clash_locally_completed_sessions_v1';
const AUTH_TOKEN_KEY = 'clash_auth_token';
const AUTH_ROLE_KEY = 'clash_auth_role';

export const LoungeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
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
  const [theme, setTheme] = useState<ThemeSettings>(defaultThemeSettings);
  const [currentRole, setCurrentRole] = useState<UserRole>('guest');
  const [isLoaded, setIsLoaded] = useState(false);

  // Sync state & network status
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  // Refs for race-condition prevention and stomping defense
  const isIncomingUpdate = useRef(false);
  // Highest state version we have seen, and the version the current theme came from.
  // A stale serverless instance must never repaint an older theme over a newer one.
  const serverVersionRef = useRef(0);
  // Always-current theme, so a background write can never persist a stale copy.
  const themeRef = useRef<ThemeSettings>(theme);
  const themeVersionRef = useRef(0);
  useEffect(() => { themeRef.current = theme; }, [theme]);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const completedSessionsRef = useRef<Set<string>>(new Set());
  const hasPendingChangesRef = useRef(false);
  const lastMutationTimeRef = useRef(0);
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
      const savedCompleted = localStorage.getItem(COMPLETED_SESSIONS_KEY);
      if (savedCompleted) {
        const ids: string[] = JSON.parse(savedCompleted);
        if (Array.isArray(ids)) {
          ids.forEach((id) => completedSessionsRef.current.add(id));
        }
      }
    } catch {}

    // Read cached state immediately
    try {
      const cached = localStorage.getItem(STORAGE_KEY);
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
          if (parsed.theme) {
            setTheme(parsed.theme);
            applyThemeToDocument(parsed.theme);
          }
        }
      }
    } catch (e) {
      console.warn('[Offline-First] Local cache parse warning:', e);
    }

    // Read cached role
    try {
      const savedRole = localStorage.getItem(AUTH_ROLE_KEY) as UserRole;
      if (savedRole === 'admin' || savedRole === 'it') {
        setCurrentRole(savedRole);
      }
    } catch {}

    setIsLoaded(true);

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

  // 3. Theme sync to DOM
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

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
      theme,
      _updatedAt: Date.now(),
    };
  }, [devices, games, menuItems, sessions, expenses, customers, maintenance, tournaments, currentShift, settings, theme]);

  // 5. Server Push Engine (With Retry & Offline Support)
  const pushToServer = useCallback(async (customPayload?: any) => {
    const payload = customPayload || getCurrentPayload();
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    try {
      setSyncStatus('syncing');
      const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/lounge', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setSyncStatus('synced');
        hasPendingChangesRef.current = false;
      } else if (res.status === 409) {
        // The server recomputed a closed bill and did not accept the total that
        // was sent. The record is saved with the server's figures, so adopt them
        // instead of pushing the same numbers again.
        const data = await res.json().catch(() => null);
        if (data && data.code === 'TOTAL_MISMATCH_CORRECTED' && data.state) {
          applyServerState(data.state, data.correctedSessionIds || []);
          setSyncWarning(
            'Server recalculated one or more closed invoices and corrected the total. Check the latest invoices in Finance.'
          );
          setSyncStatus('synced');
          hasPendingChangesRef.current = false;
          return;
        }
        setSyncStatus('offline');
      } else if (res.status === 401) {
        // Staff credentials needed or expired; keep local data safe
        setSyncStatus('offline');
      } else {
        setSyncStatus('offline');
      }
    } catch {
      setSyncStatus('offline');
    }
  }, [getCurrentPayload]);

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
  const applyServerState = useCallback((incoming: any, authoritativeSessionIds?: string[], opts?: { allowTheme?: boolean }) => {
    if (!incoming || typeof incoming !== 'object') return;

    // Protection: If local changes happened within 10 seconds and have not synced, do not overwrite sessions!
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
            mergedMap.set(srvSession.id, locSession);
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

      const finalSessions = Array.from(mergedMap.values());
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
      const localExpIds = new Set(prevExp.map((e) => e.id));
      const newFromSrv = incoming.expenses.filter((e: Expense) => !localExpIds.has(e.id));
      return [...prevExp, ...newFromSrv];
    });

    // Non-conflicting entities
    if (!isRecentlyMutated) {
      if (Array.isArray(incoming.games)) setGames(incoming.games);
      if (Array.isArray(incoming.menuItems)) setMenuItems(incoming.menuItems);
      if (Array.isArray(incoming.customers)) setCustomers(incoming.customers);
      if (Array.isArray(incoming.maintenance)) setMaintenance(incoming.maintenance);
      if (Array.isArray(incoming.tournaments)) setTournaments(incoming.tournaments);
      if (incoming.currentShift) setCurrentShift(incoming.currentShift);
      if (incoming.settings) setSettings(incoming.settings);
      const incomingVersion = typeof incoming.version === 'number' ? incoming.version : 0;
      if (typeof incoming.version === 'number') {
        serverVersionRef.current = Math.max(serverVersionRef.current, incomingVersion);
      }
      // Single source of truth: the highest version wins. Without this, a poll
      // answered by another serverless instance that still holds the previous
      // theme repaints the app and the colours oscillate.
      const allowTheme = opts?.allowTheme !== false;
      if (allowTheme && incoming.theme && incomingVersion >= themeVersionRef.current) {
        themeVersionRef.current = incomingVersion;
        setTheme(incoming.theme);
        applyThemeToDocument(incoming.theme);
      }
    }

    setIsLoaded(true);

    // Update local storage with safe merged state
    try {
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
        theme: themeRef.current,
        _updatedAt: Date.now(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mergedPayload));
    } catch {}
  }, [authSettings, currentShift, customers, expenses, games, maintenance, menuItems, settings, theme, tournaments]);

  // 9. Sync & Event Source Initialization
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let pollInterval: NodeJS.Timeout | null = null;

    // Cross-tab broadcast synchronization
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const bc = new BroadcastChannel('clash_realtime_sync');
        bc.onmessage = (event) => {
          if (event.data) {
            applyServerState(event.data, undefined, { allowTheme: false });
          }
        };
        broadcastChannelRef.current = bc;
      } catch {}
    }

    // Initial server fetch
    fetch('/api/lounge')
      .then((res) => res.json())
      .then((data) => {
        applyServerState(data);
      })
      .catch(() => {
        // Fallback to offline state
        setSyncStatus('offline');
      });

    // SSE connection
    try {
      eventSource = new EventSource('/api/lounge/events');
      eventSource.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          // Two serverless instances can broadcast their own copy of the state;
          // letting them repaint the theme is what made the colours oscillate.
          // The theme is adopted once at load, then only the device that changed
          // it decides.
          applyServerState(parsed, undefined, { allowTheme: false });
        } catch {}
      };
    } catch {}

    // Polling heartbeat every 12 seconds
    pollInterval = setInterval(() => {
      fetch('/api/lounge')
        .then((res) => res.json())
        .then((data) => {
          // The theme is not live data: a poll answered by a different
          // serverless instance may still hold the previous colours, so the
          // heartbeat is never allowed to repaint it. Only a real change
          // (push/SSE or the first load) may.
          applyServerState(data, undefined, { allowTheme: false });
        })
        .catch(() => {
          setSyncStatus('offline');
        });
    }, 12000);

    return () => {
      if (eventSource) eventSource.close();
      if (pollInterval) clearInterval(pollInterval);
      if (broadcastChannelRef.current) {
        broadcastChannelRef.current.close();
        broadcastChannelRef.current = null;
      }
    };
  }, [applyServerState]);

  // 10. Local Mutation Observer (Synchronous Local Persistence + Cross-tab Broadcast + Debounced Server Sync)
  useEffect(() => {
    if (!isLoaded) return;
    if (isIncomingUpdate.current) {
      isIncomingUpdate.current = false;
      return;
    }

    const payload = getCurrentPayload();

    // 1. Synchronous disk write to localStorage (Guaranteed 0ms offline safety)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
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

    // 4. Trigger debounced background sync
    debouncedPushToServer(payload);
  }, [devices, games, menuItems, sessions, expenses, customers, maintenance, tournaments, currentShift, settings, authSettings, theme, isLoaded, getCurrentPayload, debouncedPushToServer]);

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
  }: {
    deviceId: string;
    mode: PlayMode;
    sessionType: SessionType;
    plannedMinutes?: number;
    customerName?: string;
    customerPhone?: string;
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
      customerName: sanitizeText(customerName || 'Cash Customer', 60),
      customerPhone: sanitizePhone(customerPhone),
      status: 'active',
      hourlyRate: rate,
    };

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
      paymentMethod,
    };

    // 2. CRITICAL: Register in permanent local completed set to prevent server resurrection
    completedSessionsRef.current.add(sessionId);
    try {
      localStorage.setItem(
        COMPLETED_SESSIONS_KEY,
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
                  lastVisit: 'Today',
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
              lastVisit: 'Today',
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
      deviceName: 'Takeaway Cafe Order',
      mode: 'single',
      sessionType: 'open',
      startTime: new Date().toISOString(),
      endTime: new Date().toISOString(),
      orders,
      discount: 0,
      customerName: sanitizeText(customerName || 'Takeaway Customer', 60),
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
    setExpenses((prev) => [newExp, ...prev]);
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
          lastVisit: 'Today',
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

  const updateTheme = (newTheme: Partial<ThemeSettings>) => {
    setTheme((prev) => {
      const updated = { ...prev, ...newTheme };
      applyThemeToDocument(updated);
      return updated;
    });
    // A local choice outranks every state version we already know about; only a
    // strictly newer server state (our own write landing) may replace it.
    themeVersionRef.current = Math.max(themeVersionRef.current, serverVersionRef.current);
    hasPendingChangesRef.current = true;
    lastMutationTimeRef.current = Date.now();
    // Persist the choice straight away: the pre-hydration script in the layout
    // reads this copy, so the next load paints the chosen colours immediately.
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const stored = raw ? JSON.parse(raw) : {};
      stored.theme = { ...(stored.theme || {}), ...newTheme };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {}
    debouncedPushToServer();
  };

  // Auth Operations
  const login = async (password: string) => {
    if (!password) {
      return { success: false, error: 'Please enter your password.' };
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
        return { success: false, error: data.error || 'Authentication failed.' };
      }
    } catch {
      return { success: false, error: 'Network error connecting to authentication server.' };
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
      theme,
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
        theme,
        updateTheme,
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
        quickCafeSale,
        addExpense,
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
