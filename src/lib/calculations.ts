import { GameSession, Device, LoungeSettings, AuthSettings, Expense, Shift } from '../types';

export const defaultLoungeSettings: LoungeSettings = {
  gracePeriodMinutes: 5,
  minimumCharge: 15,
};

// Passwords are never shipped in the bundle. The server stores salted scrypt
// hashes here and seeds them from ADMIN_PASSWORD / IT_PASSWORD.
export const defaultAuthSettings: AuthSettings = {
  adminPassword: '',
  itPassword: '',
};


/**
 * Format currency in Egyptian Pounds (EGP)
 */
export function formatCurrency(amount: number): string {
  // Western digits everywhere: they read cleanest in Cairo and match the keypad.
  return `${Math.round(amount * 100) / 100} ج.م`;
}

const AR_LOCALE = 'ar-EG-u-nu-latn';

/** Short Arabic date + time, e.g. "27 ديسمبر، 8:30 م". */
export function formatArabicDateTime(value?: string | Date): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(AR_LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(d);
}

/** Arabic date only, e.g. "27 ديسمبر 2026". */
export function formatArabicDate(value?: string | Date): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(AR_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

/** Arabic clock time, e.g. "8:30 م". */
export function formatArabicTime(value?: string | Date): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(AR_LOCALE, { hour: '2-digit', minute: '2-digit' }).format(d);
}

/**
 * Format duration in minutes to readable English string (e.g. 1h 45m)
 */
/** Arabic count phrasing for list sizes (١ عنصر، عنصرين، ٣ عناصر …). */
export function formatItemCount(count: number): string {
  if (count === 0) return 'مفيش عناصر';
  if (count === 1) return 'عنصر واحد';
  if (count === 2) return 'عنصرين';
  if (count <= 10) return `${count} عناصر`;
  return `${count} عنصر`;
}

/** Arabic labels for expense categories, shared by the screen and the CSV export. */
export const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  rent: 'إيجار',
  electricity: 'كهرباء',
  maintenance: 'صيانة',
  supplies: 'بضاعة ومستلزمات',
  salaries: 'رواتب',
  other: 'مصاريف عامة',
};

/** Arabic label for a stored payment method enum. */
export function formatPaymentMethod(method?: string): string {
  if (method === 'card') return 'كارت';
  if (method === 'vodafone_cash') return 'فودافون كاش';
  return 'كاش';
}

/** Arabic count phrasing for the games library (لعبة واحدة، لعبتين، ٥ ألعاب …). */
export function formatGameCount(count: number): string {
  if (count === 0) return 'مفيش ألعاب';
  if (count === 1) return 'لعبة واحدة';
  if (count === 2) return 'لعبتين';
  if (count <= 10) return `${count} ألعاب`;
  return `${count} لعبة`;
}

export function formatMinutesArabic(totalMinutes: number): string {
  if (totalMinutes < 0) totalMinutes = 0;
  const hours = Math.floor(totalMinutes / 60);
  const mins = Math.floor(totalMinutes % 60);

  if (hours === 0) {
    return `${mins} د`;
  }
  if (mins === 0) {
    return `${hours} س`;
  }
  return `${hours} س ${mins} د`;
}

export const formatMinutes = formatMinutesArabic;

/**
 * Format seconds to timer display (HH:MM:SS)
 */
export function formatTimer(totalSeconds: number): string {
  if (totalSeconds < 0) totalSeconds = 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);

  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Calculate active session statistics (elapsed seconds, elapsed minutes, remaining minutes, cost)
 * Applies business rules: Grace Period (free if <= gracePeriodMinutes) and Minimum Charge.
 */
export function calculateSessionLiveStats(
  session: GameSession, 
  customNow?: Date,
  settings: LoungeSettings = defaultLoungeSettings
) {
  const startTime = new Date(session.startTime).getTime();
  const current = (session.endTime ? new Date(session.endTime) : (customNow || new Date())).getTime();
  const elapsedMs = Math.max(0, current - startTime);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const elapsedMinutes = elapsedSeconds / 60;

  // Hourly cost calculation (exact minute-based calculation)
  const rawTimeCost = (elapsedMinutes / 60) * session.hourlyRate;
  let timeCost = rawTimeCost;
  let appliedRule: 'grace_period' | 'minimum_charge' | 'standard' = 'standard';

  // Apply Grace Period
  if (settings && elapsedMinutes <= settings.gracePeriodMinutes) {
    timeCost = 0;
    appliedRule = 'grace_period';
  } 
  // Apply Minimum Charge
  else if (settings && settings.minimumCharge > 0 && rawTimeCost < settings.minimumCharge) {
    timeCost = settings.minimumCharge;
    appliedRule = 'minimum_charge';
  }

  // Orders cost calculation
  const ordersCost = session.orders.reduce((sum, ord) => sum + ord.price * ord.quantity, 0);

  // Remaining minutes for fixed session
  let remainingSeconds = 0;
  let isOvertime = false;
  let progressPercentage = 100;

  if (session.sessionType === 'fixed' && session.plannedMinutes) {
    const totalPlannedSeconds = session.plannedMinutes * 60;
    const diffSeconds = totalPlannedSeconds - elapsedSeconds;
    
    if (diffSeconds > 0) {
      remainingSeconds = diffSeconds;
      progressPercentage = Math.min(100, Math.round((elapsedSeconds / totalPlannedSeconds) * 100));
    } else {
      remainingSeconds = 0;
      isOvertime = true;
      progressPercentage = 100;
    }
  }

  const grandTotal = Math.max(0, (timeCost + ordersCost) - (session.discount || 0));

  return {
    elapsedSeconds,
    elapsedMinutes: Math.floor(elapsedMinutes),
    exactMinutes: elapsedMinutes,
    remainingSeconds,
    remainingMinutes: Math.ceil(remainingSeconds / 60),
    isOvertime,
    progressPercentage,
    rawTimeCost: Math.round(rawTimeCost),
    timeCost: Math.round(timeCost),
    appliedRule,
    ordersCost,
    grandTotal: Math.round(grandTotal),
  };
}

/**
 * The single source of truth for closing a session's bill.
 *
 * This runs on the cashier's device (so a session can always be closed while
 * offline) and again on the server (so a tampered total is caught). Both sides
 * feed the same inputs into the same function, so the numbers agree.
 */
export interface SessionTotals {
  totalTimeMinutes: number;
  totalTimeCost: number;
  totalOrdersCost: number;
  discount: number;
  grandTotal: number;
  /** What was already collected when the session opened. */
  paidInAdvance: number;
  /** What is left to collect at the counter. */
  balanceDue: number;
}

/**
 * A bill that carries cafe money but no cafe lines.
 *
 * The bills recovered from the audit log after the December wipe have their
 * cafe total and none of their items: the amount is real and the lines were
 * never recorded. A printed bill has to say that, or the customer sees a total
 * that its own lines do not add up to.
 */
export function hasUnrecordedCafe(
  session: Pick<GameSession, 'orders' | 'totalOrdersCost'>
): boolean {
  return (Number(session.totalOrdersCost) || 0) > 0 && (!session.orders || session.orders.length === 0);
}

/**
 * The price of a session when it is opened, which is what a customer pays in
 * advance: the full booked time for a fixed session, one hour for an open one.
 */
export function sessionPriceAtOpen(
  hourlyRate: number,
  sessionType: 'open' | 'fixed',
  plannedMinutes?: number
): number {
  const rate = Number(hourlyRate) || 0;
  if (sessionType === 'fixed') {
    const minutes = Math.max(10, Math.min(1440, Math.floor(plannedMinutes || 60)));
    return Math.max(0, Math.round((rate * minutes) / 60));
  }
  return Math.max(0, Math.round(rate));
}

export function finalizeSessionTotals(
  session: Pick<
    GameSession,
    'startTime' | 'endTime' | 'hourlyRate' | 'orders' | 'discount' | 'sessionType' | 'plannedMinutes' | 'paidInAdvance'
  >,
  settings: LoungeSettings = defaultLoungeSettings
): SessionTotals {
  const stats = calculateSessionLiveStats(
    { ...(session as GameSession), discount: 0 },
    undefined,
    settings
  );

  const totalTimeCost = Math.round(stats.timeCost);
  const totalOrdersCost = Math.round(stats.ordersCost);
  const subtotal = totalTimeCost + totalOrdersCost;
  const rawDiscount = Number(session.discount);
  const safeDiscount = Number.isFinite(rawDiscount)
    ? Math.max(0, Math.min(Math.round(rawDiscount * 100) / 100, subtotal))
    : 0;

  const grandTotal = Math.max(0, subtotal - safeDiscount);
  const advance = Number(session.paidInAdvance);
  const paidInAdvance = Number.isFinite(advance) ? Math.max(0, Math.min(Math.round(advance), grandTotal)) : 0;

  return {
    totalTimeMinutes: stats.exactMinutes,
    totalTimeCost,
    totalOrdersCost,
    discount: safeDiscount,
    grandTotal,
    paidInAdvance,
    balanceDue: Math.max(0, grandTotal - paidInAdvance),
  };
}

/**
 * Cashier shift totals.
 *
 * Only cash moves through the drawer: card and Vodafone Cash sales are counted
 * separately, and only cash expenses are subtracted from what should be there.
 */
export interface ShiftTotals {
  /** Collected before the session started (paid in advance). */
  advanceCollected: number;
  /** Collected at the counter when the session closed. */
  collectedAtClose: number;
  cashRevenue: number;
  cardRevenue: number;
  vodafoneCashRevenue: number;
  totalRevenue: number;
  cashExpenses: number;
  otherExpenses: number;
  totalExpenses: number;
  expectedCash: number;
  invoicesCount: number;
}

export function computeShiftTotals(
  sessions: GameSession[],
  expenses: Expense[],
  shift: Shift
): ShiftTotals {
  const shiftStart = new Date(shift.openedAt).getTime();

  const closedInShift = (sessions || []).filter((s) => {
    if (s.status !== 'completed') return false;
    const at = new Date(s.endTime || s.startTime).getTime();
    return Number.isFinite(at) && at >= shiftStart;
  });

  const sumByMethod = (method: 'cash' | 'card' | 'vodafone_cash') =>
    closedInShift
      .filter((s) => (s.paymentMethod || 'cash') === method)
      .reduce((sum, s) => sum + Math.max(0, s.grandTotal || 0), 0);

  const cashRevenue = sumByMethod('cash');
  const cardRevenue = sumByMethod('card');
  const vodafoneCashRevenue = sumByMethod('vodafone_cash');

  const shiftExpenses = (expenses || []).filter(
    (e) => new Date(e.date).getTime() >= shiftStart
  );
  const cashExpenses = shiftExpenses
    .filter((e) => (e.paymentMethod || 'cash') === 'cash')
    .reduce((sum, e) => sum + Math.max(0, e.amount || 0), 0);
  const totalExpenses = shiftExpenses.reduce((sum, e) => sum + Math.max(0, e.amount || 0), 0);

  const advanceCollected = closedInShift.reduce(
    (sum, s) => sum + Math.max(0, Math.min(s.paidInAdvance || 0, s.grandTotal || 0)),
    0
  );
  const collectedAtClose = closedInShift.reduce(
    (sum, s) => sum + Math.max(0, (s.grandTotal || 0) - Math.max(0, Math.min(s.paidInAdvance || 0, s.grandTotal || 0))),
    0
  );

  return {
    advanceCollected,
    collectedAtClose,
    cashRevenue,
    cardRevenue,
    vodafoneCashRevenue,
    totalRevenue: cashRevenue + cardRevenue + vodafoneCashRevenue,
    cashExpenses,
    otherExpenses: totalExpenses - cashExpenses,
    totalExpenses,
    expectedCash: Math.max(0, (shift.startingCash || 0) + cashRevenue - cashExpenses),
    invoicesCount: closedInShift.length,
  };
}

/**
 * Sound effects using standard Web Audio API
 */
export function playSound(type: 'beep' | 'warning' | 'finished' | 'cash') {
  if (typeof window === 'undefined') return;

  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    
    const ctx = new AudioContextClass();

    if (type === 'beep') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } else if (type === 'warning') {
      [0, 0.15].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(650, ctx.currentTime + offset);
        gain.gain.setValueAtTime(0.15, ctx.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.1);
      });
    } else if (type === 'finished') {
      [400, 600, 800].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + idx * 0.18;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.2, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.25);
      });
    } else if (type === 'cash') {
      [987.77, 1318.51].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + idx * 0.1;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.25, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.4);
      });
    }
  } catch {
    // Audio policy fallback
  }
}
