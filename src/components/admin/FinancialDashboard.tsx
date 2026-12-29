'use client';

import React, { useEffect, useState } from 'react';
import { formatArabicDateTime } from '@/lib/calculations';
import {
  Wallet,
  Plus,
  CheckCircle2,
  FileText,
  Receipt,
  Sliders,
  FileSpreadsheet,
  Trash2,
  History
} from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { formatCurrency, formatMinutes, computeShiftTotals, formatPaymentMethod, EXPENSE_CATEGORY_LABELS } from '../../lib/calculations';
import { NumericInput } from '../shared/NumericInput';
import { Expense, GameSession } from '../../types';
import { InvoiceDetailsModal } from './InvoiceDetailsModal';
import { LoungeSettingsModal } from './LoungeSettingsModal';
import { ExportReportsModal } from './ExportReportsModal';

export const FinancialDashboard: React.FC = () => {
  const {
    sessions,
    expenses,
    currentShift,
    addExpense,
    closeShift,
    openNewShift,
  } = useLounge();

  // Deletions are confirmed in place: the row asks first, then the record goes.
  const { deleteExpense, deleteInvoice } = useLounge();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [auditEntries, setAuditEntries] = useState<any[]>([]);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);

  const loadAudit = React.useCallback(async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('clash_auth_token') : null;
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/admin/audit?limit=200', { headers, credentials: 'include', cache: 'no-store' });
      if (!res.ok) {
        setAuditError('سجل التدقيق متاح للإدارة بس.');
        return;
      }
      const data = await res.json();
      setAuditEntries(Array.isArray(data.entries) ? data.entries : []);
      setAuditError(null);
    } catch {
      setAuditError('تعذّر تحميل سجل التدقيق.');
    }
  }, []);

  React.useEffect(() => {
    if (showAuditModal) loadAudit();
  }, [showAuditModal, loadAudit]);

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<Expense['category']>('supplies');
  const [expenseAmount, setExpenseAmount] = useState<number>(0);
  const [expenseNotes, setExpenseNotes] = useState('');
  const [expensePayment, setExpensePayment] = useState<'cash' | 'card' | 'vodafone_cash'>('cash');

  const [showShiftModal, setShowShiftModal] = useState(false);
  const [actualClosingCash, setActualClosingCash] = useState<number>(0);

  const [showNewShiftModal, setShowNewShiftModal] = useState(false);
  const [newCashierName, setNewCashierName] = useState('');
  const [newStartingCash, setNewStartingCash] = useState<number>(500);

  const [selectedInvoiceSession, setSelectedInvoiceSession] = useState<GameSession | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  // The browser carries the last 30 days. Everything older stays on the server:
  // its totals come down as a few numbers, and the rows themselves only when
  // someone asks to see the older invoices.
  const [historyTotals, setHistoryTotals] = useState<{
    sessions: { count: number; timeRevenue: number; cafeRevenue: number; discounts: number };
    expenses: { count: number; amount: number };
  } | null>(null);
  const [older, setOlder] = useState<{ sessions: GameSession[]; expenses: Expense[] } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('clash_auth_token');
    fetch('/api/lounge/history?summary=1', {
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data?.totals && setHistoryTotals(data.totals))
      .catch(() => undefined);
  }, []);

  const loadOlder = () => {
    const token = localStorage.getItem('clash_auth_token');
    fetch('/api/lounge/history', {
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setOlder({ sessions: data.sessions || [], expenses: data.expenses || [] }))
      .catch(() => undefined);
  };

  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const olderCompleted = older?.sessions || [];
  const allCompleted = [...completedSessions, ...olderCompleted];
  const olderExpenses = older?.expenses || [];
  const allExpenses = [...expenses, ...olderExpenses];

  const totalTimeRevenue =
    completedSessions.reduce((acc, s) => acc + (s.totalTimeCost || 0), 0) +
    (historyTotals?.sessions.timeRevenue || 0);

  const totalCafeRevenue =
    completedSessions.reduce((acc, s) => acc + (s.totalOrdersCost || 0), 0) +
    (historyTotals?.sessions.cafeRevenue || 0);

  const totalDiscounts =
    completedSessions.reduce((acc, s) => acc + (s.discount || 0), 0) +
    (historyTotals?.sessions.discounts || 0);

  const totalGrossRevenue = Math.max(0, totalTimeRevenue + totalCafeRevenue - totalDiscounts);
  const totalExpenses =
    expenses.reduce((acc, e) => acc + (Math.max(0, e.amount) || 0), 0) +
    (historyTotals?.expenses.amount || 0);
  const netProfit = totalGrossRevenue - totalExpenses;

  // Drawer math counts cash only; card and Vodafone Cash never sit in the till.
  const shiftTotals = computeShiftTotals(sessions, expenses, currentShift);

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeAmount = Math.max(0, Number(expenseAmount) || 0);
    if (!expenseTitle.trim() || safeAmount <= 0) return;

    addExpense({
      title: expenseTitle.trim(),
      category: expenseCategory,
      amount: safeAmount,
      notes: expenseNotes.trim(),
      recordedBy: currentShift.cashierName,
      paymentMethod: expensePayment,
    });

    setExpenseTitle('');
    setExpenseAmount(0);
    setExpenseNotes('');
    setExpensePayment('cash');
    setShowExpenseModal(false);
  };

  const handleCloseShiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeClosing = Math.max(0, Number(actualClosingCash) || 0);
    closeShift(safeClosing);
    setShowShiftModal(false);
  };

  const handleOpenNewShiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCashierName.trim()) return;
    const safeStarting = Math.max(0, Number(newStartingCash) || 0);
    openNewShift(safeStarting, newCashierName.trim());
    setShowNewShiftModal(false);
  };

  return (
    <div className="space-y-6 text-[#DEDEDE]">
      {/* Header */}
      <div dir="ltr" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#333333]/60">
        <div dir="ltr" className="text-left">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              <span dir="ltr" className="inline-block">Clash<span className="text-white">.</span></span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">الحسابات والورديات</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            متابعة إيرادات الصالة والكافيه والمصاريف اليومية
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {currentShift.status === 'open' ? (
            <button
              onClick={() => setShowShiftModal(true)}
              className="justify-center px-4 py-2.5 rounded-full border border-white/20 bg-white/5 hover:bg-white/20 text-[#D4D4D4] font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95"
              title="اقفل الوردية وعدّ الدرج"
            >
              <Wallet className="w-4 h-4" />
              <span>إغلاق الوردية</span>
            </button>
          ) : (
            <button
              onClick={() => setShowNewShiftModal(true)}
              className="justify-center px-4 py-2.5 rounded-full border border-emerald-500/40 bg-white/5 hover:bg-white/20 text-black font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95"
              title="افتح وردية جديدة"
            >
              <Wallet className="w-4 h-4" />
              <span>فتح وردية</span>
            </button>
          )}

          <button
            onClick={() => setShowExportModal(true)}
            className="justify-center px-4 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] hover:bg-[#1F1F1F] text-[#DEDEDE] hover:text-white font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95"
            title="تصدير Excel و CSV"
          >
            <FileSpreadsheet className="w-4 h-4 text-white" />
            <span>تصدير تقرير</span>
          </button>

          <button
            onClick={() => setShowSettingsModal(true)}
            className="justify-center px-4 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] hover:bg-[#1F1F1F] text-[#DEDEDE] hover:text-white font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95"
            title="ظبط فترة السماح وأقل حساب"
          >
            <Sliders className="w-4 h-4 text-white" />
            <span>قواعد الحساب</span>
          </button>

          <button
            onClick={() => setShowAuditModal(true)}
            className="justify-center px-4 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] hover:bg-[#1F1F1F] text-[#DEDEDE] hover:text-white font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95"
            title="سجل التدقيق — كل إنشاء ومسح"
          >
            <History className="w-4 h-4 text-white" />
            <span>سجل التدقيق</span>
          </button>

          <button
            onClick={() => setShowExpenseModal(true)}
            className="col-span-2 justify-center px-4 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] hover:bg-[#1F1F1F] text-[#DEDEDE] hover:text-white font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95"
          >
            <Plus className="w-4 h-4 text-white" />
            <span>تسجيل مصروف</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        
        {/* Net Profit */}
        <div className="p-4 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl">
          <div className={`text-xs font-bold mb-1 ${netProfit < 0 ? 'text-[#D4D4D4]' : 'text-white'}`}>
            {netProfit < 0 ? 'خسارة صافية' : 'ربح صافي'}
          </div>
          <div className={`text-2xl font-black ${netProfit < 0 ? 'text-[#D4D4D4]' : 'text-white'}`}>
            {formatCurrency(netProfit)}
          </div>
          <p className="text-[11px] text-[#8C8C8C] mt-2">الإيرادات - المصاريف</p>
        </div>

        {/* Total Revenues */}
        <div className="p-4 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl">
          <div className="text-xs font-bold text-white mb-1">إجمالي الإيرادات</div>
          <div className="text-2xl font-black text-white">{formatCurrency(totalGrossRevenue)}</div>
          <p className="text-[11px] text-[#8C8C8C] mt-2">لعب: {formatCurrency(totalTimeRevenue)} • كافيه: {formatCurrency(totalCafeRevenue)}</p>
          <p className="text-[11px] text-[#DEDEDE] mt-1">
            مدفوع مقدم: <span className="font-bold">{formatCurrency(shiftTotals.advanceCollected)}</span>
            {' '}• محصّل عند الإغلاق: <span className="font-bold">{formatCurrency(shiftTotals.collectedAtClose)}</span>
          </p>
        </div>

        {/* Cafe Sales */}
        <div className="p-4 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl">
          <div className="text-xs font-bold text-[#DEDEDE] mb-1">مبيعات الكافيه</div>
          <div className="text-2xl font-black text-white">{formatCurrency(totalCafeRevenue)}</div>
          <p className="text-[11px] text-[#8C8C8C] mt-2">مشروبات وسناكس</p>
        </div>

        {/* Expenses */}
        <div className="p-4 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl">
          <div className="text-xs font-bold text-[#D4D4D4] mb-1">إجمالي المصاريف</div>
          <div className="text-2xl font-black text-white">{formatCurrency(totalExpenses)}</div>
          <p className="text-[11px] text-[#8C8C8C] mt-2">بضاعة وصيانة وفواتير</p>
        </div>
      </div>

      {/* Cashier shift */}
      <div className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">وردية الكاشير</h3>
          <span
            className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
              currentShift.status === 'open'
                ? 'bg-white/5 border-white/20 text-black'
                : 'bg-zinc-800/80 border-zinc-600/60 text-zinc-300'
            }`}
          >
            {currentShift.status === 'open' ? 'مفتوحة' : 'مقفولة'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60">
            <span className="block text-[10px] text-[#8C8C8C] mb-0.5">مبيعات كاش</span>
            <span className="font-bold text-white">{formatCurrency(shiftTotals.cashRevenue)}</span>
          </div>
          <div className="p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60">
            <span className="block text-[10px] text-[#8C8C8C] mb-0.5">مبيعات كارت</span>
            <span className="font-bold text-white">{formatCurrency(shiftTotals.cardRevenue)}</span>
          </div>
          <div className="p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60">
            <span className="block text-[10px] text-[#8C8C8C] mb-0.5">فودافون كاش</span>
            <span className="font-bold text-white">{formatCurrency(shiftTotals.vodafoneCashRevenue)}</span>
          </div>
          <div className="p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60">
            <span className="block text-[10px] text-[#8C8C8C] mb-0.5">المتوقع في الدرج</span>
            <span className="font-bold text-white">{formatCurrency(shiftTotals.expectedCash)}</span>
          </div>
        </div>

        <p className="text-[11px] text-[#8C8C8C]">
          {currentShift.cashierName || 'كاشير'} · فتحت {formatArabicDateTime(currentShift.openedAt)} ·{' '}
          {shiftTotals.invoicesCount} فاتورة مقفولة
        </p>

        {/* The drawer verdict is the number that matters most on this screen:
            it says in words whether the count is short, over, or exact. */}
        {currentShift.status === 'closed' && currentShift.cashDifference !== undefined && (
          <div
            className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
              currentShift.cashDifference === 0
                ? 'border-white/20 bg-white/5'
                : currentShift.cashDifference < 0
                  ? 'border-white bg-[#1C1C1C] shadow-[0_0_0_1px_rgba(255,255,255,0.25)]'
                  : 'border-white/40 bg-white/5'
            }`}
          >
            <span className={`text-xs ${currentShift.cashDifference === 0 ? 'font-bold text-[#DEDEDE]' : 'font-black text-white'}`}>
              {currentShift.cashDifference === 0
                ? 'الدرج مطابق — مفيش فرق'
                : currentShift.cashDifference < 0
                  ? 'عجز في الدرج'
                  : 'زيادة في الدرج'}
            </span>
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <span dir="ltr">{formatCurrency(Math.abs(currentShift.cashDifference))}</span>
              <span className="text-[10px] font-normal text-[#8C8C8C]">
                المعدود {formatCurrency(currentShift.actualClosingCash ?? 0)} · المتوقع{' '}
                {formatCurrency(shiftTotals.expectedCash)}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Tables Row: Expenses & Completed Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Expenses Table */}
        <div className="p-6 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
            <h3 className="text-sm font-bold text-white">سجل المصاريف</h3>
            <span className="text-xs font-bold text-[#D4D4D4] bg-white/5 px-2.5 py-0.5 rounded-full border border-white/15">
              {formatCurrency(totalExpenses)}
            </span>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {historyTotals && historyTotals.expenses.count > 0 && !older && (
              <button
                onClick={loadOlder}
                className="w-full py-2 rounded-2xl border border-dashed border-[#333333] text-[11px] text-[#8C8C8C] hover:text-white hover:border-white transition-colors"
              >
                عرض {historyTotals.expenses.count} مصروف أقدم من ٣٠ يوم
              </button>
            )}
            {allExpenses.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#8C8C8C] border border-dashed border-[#333333] rounded-2xl">
                مفيش مصاريف النهاردة
              </div>
            ) : (
              allExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-white">{exp.title}</div>
                    <div className="text-[11px] text-[#8C8C8C] mt-0.5">
                      {exp.notes || EXPENSE_CATEGORY_LABELS[exp.category] || 'مصروف'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="font-black text-[#D4D4D4]">-{formatCurrency(exp.amount)}</div>
                    {pendingDelete === exp.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteExpense(exp.id);
                            setPendingDelete(null);
                            setTimeout(loadAudit, 1200);
                          }}
                          className="px-2 py-1 rounded-lg bg-red-500/90 hover:bg-red-500 text-white text-[10px] font-bold"
                        >
                          امسح
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(null)}
                          className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#DEDEDE] text-[10px] font-bold"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDelete(exp.id)}
                        title="مسح المصروف"
                        aria-label="مسح المصروف"
                        className="p-1.5 rounded-lg text-[#8C8C8C] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Completed Invoices */}
        <div className="p-6 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
            <h3 className="text-sm font-bold text-white">آخر الفواتير المقفولة</h3>
            <span className="text-xs font-bold text-black bg-white/5 px-2.5 py-0.5 rounded-full border border-white/20">
              {formatCurrency(totalGrossRevenue)}
            </span>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {historyTotals && historyTotals.sessions.count > 0 && !older && (
              <button
                onClick={loadOlder}
                className="w-full py-2 rounded-2xl border border-dashed border-[#333333] text-[11px] text-[#8C8C8C] hover:text-white hover:border-white transition-colors"
              >
                عرض {historyTotals.sessions.count} فاتورة أقدم من ٣٠ يوم
              </button>
            )}
            {allCompleted.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#8C8C8C] border border-dashed border-[#333333] rounded-2xl">
                مفيش فواتير مقفولة لسه
              </div>
            ) : (
              allCompleted.map((sess) => (
                <div
                  key={sess.id}
                  onClick={() => setSelectedInvoiceSession(sess)}
                  className="p-3 rounded-2xl bg-[#1A1A1A] hover:bg-[#1F1F1F] border border-[#333333]/60 hover:border-white transition-all cursor-pointer flex items-center justify-between text-xs group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-[#141414] text-[#8C8C8C] group-hover:text-white transition-colors border border-[#333333]/40">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-white group-hover:text-white transition-colors">
                        {sess.deviceName} • {sess.customerName || 'عميل'}
                      </div>
                      <div className="text-[11px] text-[#8C8C8C] mt-0.5">
                        لعب: {formatMinutes(sess.totalTimeMinutes || 0)} • كافيه: {formatCurrency(sess.totalOrdersCost || 0)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-start">
                      <div className="font-black text-white">{formatCurrency(sess.grandTotal || 0)}</div>
                      <div className="text-[10px] text-[#8C8C8C] group-hover:text-[#DEDEDE] mt-0.5 capitalize">
                        {formatPaymentMethod(sess.paymentMethod)} • عرض
                      </div>
                    </div>
                    {pendingDelete === sess.id ? (
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteInvoice(sess.id);
                            setPendingDelete(null);
                            setTimeout(loadAudit, 1200);
                          }}
                          className="px-2 py-1 rounded-lg bg-red-500/90 hover:bg-red-500 text-white text-[10px] font-bold"
                        >
                          امسح
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDelete(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#DEDEDE] text-[10px] font-bold"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDelete(sess.id);
                        }}
                        title="مسح الفاتورة"
                        aria-label="مسح الفاتورة"
                        className="p-1.5 rounded-lg text-[#8C8C8C] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* MODAL: AUDIT LOG — append-only, survives every reset */}
      {showAuditModal && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl overflow-hidden text-[#DEDEDE]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#333333]/70 bg-[#1A1A1A]/60">
              <div>
                <h3 className="text-sm font-bold text-white">سجل التدقيق</h3>
                <p className="text-[11px] text-[#8C8C8C] mt-0.5">كل إنشاء ومسح للمصاريف والفواتير — سجل ثابت مبيتمسحش.</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={loadAudit}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-bold text-[#DEDEDE]"
                >
                  تحديث
                </button>
                <button
                  type="button"
                  onClick={() => setShowAuditModal(false)}
                  className="text-[#8C8C8C] hover:text-white p-1"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-4 space-y-1.5 overflow-y-auto">
              {auditError ? (
                <div className="text-center py-8 text-xs text-[#8C8C8C] border border-dashed border-[#333333] rounded-2xl">
                  {auditError}
                </div>
              ) : auditEntries.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#8C8C8C] border border-dashed border-[#333333] rounded-2xl">
                  السجل فاضي لسه
                </div>
              ) : (
                auditEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333]/60 text-[11px] space-y-1"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          entry.action === 'delete'
                            ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {entry.action === 'delete' ? 'مسح' : 'إنشاء'}
                      </span>
                      <span className="text-[#8C8C8C] shrink-0">
                        {entry.entity === 'invoice' ? 'فاتورة' : 'مصروف'}
                      </span>
                      <span className="font-bold text-white">{entry.label}</span>
                      <span className="text-[#D4D4D4] font-bold">{formatCurrency(Number(entry.amount) || 0)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-[#8C8C8C] flex-wrap">
                      <span className="text-[#DEDEDE] font-semibold">{entry.user_name || '—'}</span>
                      <span>·</span>
                      <span>{new Date(entry.created_at).toLocaleString('ar-EG')}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EXPENSE */}
      {showExpenseModal && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">تسجيل مصروف جديد</h3>
              <button
                onClick={() => setShowExpenseModal(false)}
                className="text-[#8C8C8C] hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddExpenseSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">البيان:</label>
                <input
                  type="text"
                  required
                  placeholder="مثلاً بضاعة مشروبات، صيانة دراع..."
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">المبلغ (ج.م):</label>
                  <NumericInput
                    min={0}
                    value={expenseAmount}
                    onNumberChange={setExpenseAmount}
                    placeholder="0"
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-sm font-bold focus:outline-none focus:border-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">القسم:</label>
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value as Expense['category'])}
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                  >
                    <option value="supplies">بضاعة ومستلزمات</option>
                    <option value="maintenance">صيانة</option>
                    <option value="electricity">كهربا وفواتير</option>
                    <option value="salaries">مرتبات</option>
                    <option value="rent">إيجار</option>
                    <option value="other">أخرى</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">اتدفع إزاي:</label>
                <select
                  value={expensePayment}
                  onChange={(e) => setExpensePayment(e.target.value as 'cash' | 'card' | 'vodafone_cash')}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                >
                  <option value="cash">كاش (من الدرج)</option>
                  <option value="card">كارت</option>
                  <option value="vodafone_cash">فودافون كاش</option>
                </select>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30"
                >
                  احفظ المصروف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CLOSE SHIFT */}
      {showShiftModal && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">إغلاق وردية الكاشير</h3>
              <button
                onClick={() => setShowShiftModal(false)}
                className="text-[#8C8C8C] hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#1A1A1A] border border-[#333333] text-xs space-y-2">
              <div className="flex justify-between text-[#8C8C8C]">
                <span>كاش البداية:</span>
                <span className="font-bold text-white">{formatCurrency(currentShift.startingCash)}</span>
              </div>
              <div className="flex justify-between text-[#8C8C8C]">
                <span>مبيعات كاش:</span>
                <span className="font-bold text-white">+{formatCurrency(shiftTotals.cashRevenue)}</span>
              </div>
              <div className="flex justify-between text-[#8C8C8C]">
                <span>مصاريف كاش:</span>
                <span className="font-bold text-[#D4D4D4]">-{formatCurrency(shiftTotals.cashExpenses)}</span>
              </div>
              <div className="flex justify-between font-black text-white pt-2 border-t border-[#333333]">
                <span>المتوقع في الدرج:</span>
                <span className="text-white text-sm">{formatCurrency(shiftTotals.expectedCash)}</span>
              </div>
              <div className="text-[10px] text-[#8C8C8C] pt-1">
                الكارت {formatCurrency(shiftTotals.cardRevenue)} وفودافون كاش{' '}
                {formatCurrency(shiftTotals.vodafoneCashRevenue)} مش من ضمن الدرج.
              </div>
            </div>

            <form onSubmit={handleCloseShiftSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">
                  الكاش الفعلي في الدرج:
                </label>
                <NumericInput
                  min={0}
                  value={actualClosingCash}
                  onNumberChange={setActualClosingCash}
                  placeholder="اكتب الكاش اللي عددته (0 لو الدرج فاضي)"
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-sm font-bold focus:outline-none focus:border-white"
                />
                {(() => {
                  const diff = Math.round((actualClosingCash - shiftTotals.expectedCash) * 100) / 100;
                  return (
                    <div className="mt-1.5 text-[11px] font-bold text-[#DEDEDE]">
                      {diff === 0
                        ? 'الدرج مطابق للمتوقع.'
                        : diff < 0
                          ? `عجز ${formatCurrency(Math.abs(diff))} عن المتوقع.`
                          : `زيادة ${formatCurrency(diff)} عن المتوقع.`}
                    </div>
                  );
                })()}
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowShiftModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30"
                >
                  تأكيد إغلاق الوردية
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: OPEN SHIFT */}
      {showNewShiftModal && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">فتح وردية الكاشير</h3>
              <button
                onClick={() => setShowNewShiftModal(false)}
                className="text-[#8C8C8C] hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleOpenNewShiftSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">اسم الكاشير:</label>
                <input
                  type="text"
                  required
                  placeholder="اسم الكاشير"
                  value={newCashierName}
                  onChange={(e) => setNewCashierName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">كاش البداية في الدرج:</label>
                <NumericInput
                  min={0}
                  value={newStartingCash}
                  onNumberChange={setNewStartingCash}
                  placeholder="0"
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-sm font-bold focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowNewShiftModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30"
                >
                  فتح وردية
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FULL INVOICE DETAILS & RE-PRINT */}
      {selectedInvoiceSession && (
        <InvoiceDetailsModal
          session={selectedInvoiceSession}
          onClose={() => setSelectedInvoiceSession(null)}
        />
      )}

      {/* MODAL: LOUNGE BILLING RULES */}
      {showSettingsModal && (
        <LoungeSettingsModal onClose={() => setShowSettingsModal(false)} />
      )}

      {/* MODAL: EXPORT REPORTS */}
      {showExportModal && (
        <ExportReportsModal
          onClose={() => setShowExportModal(false)}
          stats={{
            totalGrossRevenue,
            totalTimeRevenue,
            totalCafeRevenue,
            totalExpenses,
            netProfit,
            completedInvoicesCount: completedSessions.length,
          }}
        />
      )}

    </div>
  );
};
