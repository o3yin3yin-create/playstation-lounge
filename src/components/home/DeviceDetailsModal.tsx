'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Play,
  Plus,
  ArrowLeftRight,
  Receipt,
  Settings,
  Clock,
  Coffee,
  User,
  Trash2,
  Check,
  Gamepad2,
  Sparkles,
  Wallet
} from 'lucide-react';
import { Device, GameSession, PlayMode, SessionType } from '../../types';
import { useLounge } from '../../context/LoungeContext';
import { NumericInput } from '../shared/NumericInput';
import { calculateSessionLiveStats, formatTimer, formatCurrency, formatMinutes, sessionPriceAtOpen } from '../../lib/calculations';
import { DurationWheel } from '../shared/DurationWheel';

interface DeviceDetailsModalProps {
  device: Device;
  session?: GameSession;
  onClose: () => void;
  onAddOrder: (session: GameSession) => void;
  onTransfer: (session: GameSession) => void;
  onCheckout: (session: GameSession) => void;
}

export const DeviceDetailsModal: React.FC<DeviceDetailsModalProps> = ({
  device,
  session,
  onClose,
  onAddOrder,
  onTransfer,
  onCheckout,
}) => {
  const { games, startSession, deleteDevice, updateDeviceRates, updateDeviceGames, settings, recordPaidInAdvance } = useLounge();

  // Active session stats
  const [stats, setStats] = useState(() =>
    session ? calculateSessionLiveStats(session, undefined, settings) : null
  );

  // Start Session state
  const [mode, setMode] = useState<PlayMode>('single');
  const [sessionType, setSessionType] = useState<SessionType>('open');
  const [plannedMinutes, setPlannedMinutes] = useState<number>(60);
  const [customerName, setCustomerName] = useState<string>('');
  // The customer may pay the whole session up front when it opens.
  const [paidInAdvance, setPaidInAdvance] = useState<boolean>(false);
  // Ten minutes is the shortest session the shop sells, and a fixed session
  // shorter than that has no price to show: sessionPriceAtOpen would fall back
  // to a full hour, which reads like a wrong number on the screen.
  const durationValid = sessionType !== 'fixed' || plannedMinutes >= 10;
  const advancePrice = durationValid
    ? sessionPriceAtOpen(
        mode === 'single' ? device.hourlyRateSingle : device.hourlyRateMulti,
        sessionType,
        plannedMinutes
      )
    : 0;

  // Settings tab inside details
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [singleRate, setSingleRate] = useState<number>(device.hourlyRateSingle);
  const [multiRate, setMultiRate] = useState<number>(device.hourlyRateMulti);
  const [selectedGames, setSelectedGames] = useState<string[]>(device.games || []);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!session || session.status !== 'active') {
      setStats(null);
      return;
    }

    const update = () => {
      setStats(calculateSessionLiveStats(session, undefined, settings));
    };

    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [session, settings]);

  const isBusy = device.status === 'busy' && !!session;
  const isAvailable = !isBusy && device.status !== 'maintenance';

  const handleStartSession = (e: React.FormEvent) => {
    e.preventDefault();
    startSession({
      deviceId: device.id,
      mode,
      sessionType,
      plannedMinutes: sessionType === 'fixed' ? plannedMinutes : undefined,
      customerName: customerName.trim() || undefined,
      paidInAdvance: paidInAdvance ? advancePrice : undefined,
    });
    onClose();
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateDeviceRates(device.id, singleRate, multiRate);
    updateDeviceGames(device.id, selectedGames);
    setIsSettingsOpen(false);
  };

  const handleDeleteDevice = () => {
    deleteDevice(device.id);
    onClose();
  };

  // Lock background scroll while modal is active
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  const devGames = games.filter((g) => device.games.includes(g.id));

  return (
    <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full max-w-md max-h-[85vh] flex flex-col bg-[#141414] border border-[#333333] rounded-3xl shadow-2xl overflow-hidden text-[#DEDEDE]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#333333]/70 bg-[#1A1A1A]/60">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-white tracking-tight">{device.name}</h2>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#2E2E2E] border border-[#333333] text-[#DEDEDE] font-semibold">
                {device.type === 'VIP_ROOM' ? (device.vipConsoleType ? `VIP • ${device.vipConsoleType}` : 'VIP') : device.type}
              </span>
            </div>
            <p dir="ltr" className="text-xs text-[#8C8C8C] mt-0.5 text-right">{device.notes || 'جهاز ألعاب'}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsSettingsOpen(!isSettingsOpen)}
              className={`p-2 rounded-xl transition-colors ${
                isSettingsOpen ? 'bg-white text-black' : 'text-[#DEDEDE] hover:bg-[#1F1F1F]'
              }`}
              title="أسعار وإعدادات الجهاز"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-[#DEDEDE] hover:text-white hover:bg-[#1F1F1F] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          
          {/* SETTINGS VIEW (IF TOGGLED) */}
          {isSettingsOpen ? (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="text-xs font-semibold text-[#DEDEDE]">أسعار وإعدادات الجهاز:</div>
              
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333]">
                  <label className="block text-[11px] text-[#8C8C8C] mb-1">سعر الفردي (ج.م/س):</label>
                  <NumericInput
                    min={0}
                    value={singleRate}
                    onNumberChange={setSingleRate}
                    className="w-full bg-transparent text-sm font-bold text-white focus:outline-none"
                  />
                </div>

                <div className="p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333]">
                  <label className="block text-[11px] text-[#8C8C8C] mb-1">سعر المالتي (ج.م/س):</label>
                  <NumericInput
                    min={0}
                    value={multiRate}
                    onNumberChange={setMultiRate}
                    className="w-full bg-transparent text-sm font-bold text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-2">
                  الألعاب المثبتة ({selectedGames.length}):
                </label>
                <div className="space-y-1.5 max-h-40 overflow-y-auto border border-[#333333] rounded-2xl p-2 bg-[#1A1A1A]">
                  {games.map((g) => {
                    const isSelected = selectedGames.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className={`p-2 rounded-xl flex items-center justify-between text-xs cursor-pointer ${
                          isSelected ? 'bg-[#2E2E2E] text-white border border-[#333333]' : 'text-[#8C8C8C] hover:text-[#DEDEDE]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setSelectedGames(
                                isSelected
                                  ? selectedGames.filter((id) => id !== g.id)
                                  : [...selectedGames, g.id]
                              );
                            }}
                            className="rounded bg-[#0B0B0B] border-[#333333] text-white focus:ring-0"
                          />
                          <span>{g.title}</span>
                        </div>
                        <span className="text-[10px] text-[#8C8C8C]">{g.psVersion}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold shadow-md shadow-black/30 transition-colors"
              >
                احفظ إعدادات الجهاز
              </button>

              <div className="pt-2 border-t border-[#333333]/60">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full py-2 rounded-full border border-rose-900/60 bg-rose-950/30 text-[#F87171] hover:bg-rose-950/60 text-xs font-medium transition-colors"
                  >
                    حذف الجهاز
                  </button>
                ) : (
                  <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-800/60 text-center space-y-2">
                    <p className="text-xs text-rose-300 font-medium">Delete {device.name} permanently?</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="flex-1 py-1.5 rounded-full bg-[#1F1F1F] text-xs text-[#DEDEDE]"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteDevice}
                        className="flex-1 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-xs text-white font-semibold"
                      >
                        تأكيد الحذف
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </form>
          ) : isBusy && session && stats ? (
            /* ACTIVE SESSION VIEW */
            <div className="space-y-4">
              
              {/* Customer & Play Mode banner */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#1A1A1A] border border-[#333333] text-xs">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-white" />
                  <span className="font-semibold text-white">{session.customerName || 'عميل بدون اسم'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#2E2E2E] text-[#DEDEDE] font-medium text-[11px] border border-[#333333]/60">
                    {session.mode === 'multi' ? 'مالتي' : 'لاعب واحد'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#2E2E2E] text-[#DEDEDE] font-medium text-[11px] border border-[#333333]/60">
                    {session.sessionType === 'fixed' ? `${session.plannedMinutes} د` : 'مفتوحة'}
                  </span>
                </div>
              </div>

              {/* Live Timer Display */}
              <div className="p-5 rounded-3xl bg-[#1A1A1A] border border-[#333333]/80 text-center space-y-1 relative overflow-hidden">
                <div className="flex items-center justify-center gap-1.5 text-xs text-[#8C8C8C] font-medium">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>{session.sessionType === 'fixed' ? 'الوقت المتبقي' : 'الوقت اللي عدّى'}</span>
                </div>
                <div className="text-3xl font-mono font-black text-white tracking-wider">
                  {session.sessionType === 'fixed'
                    ? stats.isOvertime
                      ? `+${formatTimer(stats.elapsedSeconds - (session.plannedMinutes || 0) * 60)}`
                      : formatTimer(stats.remainingSeconds)
                    : formatTimer(stats.elapsedSeconds)}
                </div>
                {session.sessionType === 'fixed' && (
                  <span className="text-[11px] text-[#8C8C8C] block pt-1">
                    عدّى: {formatMinutes(stats.exactMinutes)} / {session.plannedMinutes} د
                  </span>
                )}
              </div>

              {/* Cost & Orders Breakdown */}
              <div className="p-4 rounded-2xl bg-[#1A1A1A] border border-[#333333] space-y-2.5 text-xs">
                <div className="flex justify-between text-[#8C8C8C]">
                  <span>حساب وقت اللعب:</span>
                  <span className="font-semibold text-white">{formatCurrency(stats.timeCost)}</span>
                </div>
                <div className="flex justify-between text-[#8C8C8C]">
                  <span>طلبات الكافيه ({session.orders.length} صنف):</span>
                  <span className="font-semibold text-white">{formatCurrency(stats.ordersCost)}</span>
                </div>
                {/* The count and the total were the only thing here: the cashier
                    could see 20 ج.م of cafe and not what it was. */}
                {session.orders.length > 0 && (
                  <ul className="space-y-1 rounded-xl bg-black/20 px-2.5 py-2">
                    {session.orders.map((order) => (
                      <li key={order.id} className="flex justify-between text-[11px] text-[#B4B4B4]">
                        <span>
                          {order.name}
                          <span className="text-[#8C8C8C]"> ×{order.quantity}</span>
                        </span>
                        <span className="text-[#DEDEDE]">{formatCurrency(order.price * order.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {(session.paidInAdvance || 0) === 0 && session.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => recordPaidInAdvance(session.id)}
                    className="w-full mt-1 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                  >
                    العميل دفع مقدم — سجّل {formatCurrency(sessionPriceAtOpen(session.hourlyRate, session.sessionType, session.plannedMinutes))}
                  </button>
                )}
                {(session.paidInAdvance || 0) > 0 && (
                  <>
                    <div className="flex justify-between text-emerald-300">
                      <span>مدفوع مقدم:</span>
                      <span className="font-bold">
                        {formatCurrency(Math.min(session.paidInAdvance || 0, stats.grandTotal))}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#DEDEDE]">
                      <span>الباقي عند الإغلاق:</span>
                      <span className="font-bold">
                        {formatCurrency(Math.max(0, stats.grandTotal - Math.min(session.paidInAdvance || 0, stats.grandTotal)))}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-[#333333]/60">
                  <span>الإجمالي الحالي:</span>
                  <span className="text-white text-base">{formatCurrency(stats.grandTotal)}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  onClick={() => onAddOrder(session)}
                  className="py-3 px-4 rounded-2xl bg-[#1F1F1F] hover:bg-[#333333] border border-[#333333]/60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4 text-white" />
                  <span>أضف طلب كافيه</span>
                </button>

                <button
                  onClick={() => onTransfer(session)}
                  className="py-3 px-4 rounded-2xl bg-[#1F1F1F] hover:bg-[#333333] border border-[#333333]/60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4 text-[#8C8C8C]" />
                  <span>نقل الجهاز</span>
                </button>
              </div>

              <button
                onClick={() => onCheckout(session)}
                className="w-full py-3.5 rounded-2xl bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-black/30 transition-colors"
              >
                <Receipt className="w-4 h-4" />
                <span>الحساب وإغلاق الجلسة ({formatCurrency(stats.grandTotal)})</span>
              </button>

            </div>
          ) : (
            /* AVAILABLE: START NEW SESSION VIEW */
            <form onSubmit={handleStartSession} className="space-y-4">
              <div className="text-xs font-semibold text-[#DEDEDE]">ابدأ جلسة لعب جديدة:</div>

              {/* Mode Select */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className={`p-3 rounded-2xl border text-center transition-all ${
                    mode === 'single'
                      ? 'bg-white text-black border-white font-bold shadow-md shadow-white/20'
                      : 'bg-[#1A1A1A] border-[#333333] text-[#8C8C8C] hover:text-white'
                  }`}
                >
                  <div className="text-xs font-bold">فردي</div>
                  <div className={`text-[11px] mt-0.5 ${mode === 'single' ? 'text-black/60' : 'text-[#8C8C8C]'}`}>
                    {device.hourlyRateSingle} ج.م/س
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('multi')}
                  className={`p-3 rounded-2xl border text-center transition-all ${
                    mode === 'multi'
                      ? 'bg-white text-black border-white font-bold shadow-md shadow-white/20'
                      : 'bg-[#1A1A1A] border-[#333333] text-[#8C8C8C] hover:text-white'
                  }`}
                >
                  <div className="text-xs font-bold">مالتي</div>
                  <div className={`text-[11px] mt-0.5 ${mode === 'multi' ? 'text-black/60' : 'text-[#8C8C8C]'}`}>
                    {device.hourlyRateMulti} ج.م/س
                  </div>
                </button>
              </div>

              {/* Session Type */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSessionType('open')}
                  className={`py-2.5 rounded-2xl border text-xs font-medium transition-all ${
                    sessionType === 'open'
                      ? 'bg-[#2E2E2E] text-white border-white font-bold'
                      : 'bg-[#1A1A1A] border-[#333333] text-[#8C8C8C] hover:text-white'
                  }`}
                >
                  وقت مفتوح
                </button>

                <button
                  type="button"
                  onClick={() => setSessionType('fixed')}
                  className={`py-2.5 rounded-2xl border text-xs font-medium transition-all ${
                    sessionType === 'fixed'
                      ? 'bg-[#2E2E2E] text-white border-white font-bold'
                      : 'bg-[#1A1A1A] border-[#333333] text-[#8C8C8C] hover:text-white'
                  }`}
                >
                  وقت محدد
                </button>
              </div>

              {sessionType === 'fixed' && (
                <div className="p-3 rounded-2xl bg-[#1A1A1A] border border-[#333333] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#8C8C8C] font-medium">اختيار المدة:</span>
                    <span className="text-[11px] font-bold text-white tabular-nums">
                      {plannedMinutes >= 10
                        ? `${formatMinutes(plannedMinutes)} · ${formatCurrency(advancePrice)}`
                        : 'اختار المدة'}
                    </span>
                  </div>
                  <DurationWheel minutes={plannedMinutes} onChange={setPlannedMinutes} />
                  {plannedMinutes < 10 && (
                    <div className="text-[10px] font-bold text-amber-300">أقل مدة ١٠ دقايق.</div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setPaidInAdvance((v) => !v)}
                className={`w-full p-3 rounded-2xl border text-start transition-all ${
                  paidInAdvance
                    ? 'bg-emerald-500/15 border-emerald-500/60 text-white'
                    : 'bg-[#1A1A1A] border-[#333333] text-[#8C8C8C] hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Wallet className="w-4 h-4" />
                    مدفوع مقدم
                  </span>
                  <span className={`text-[11px] font-bold ${paidInAdvance ? 'text-emerald-300' : 'text-[#8C8C8C]'}`}>
                    {paidInAdvance ? `اتحصّل ${formatCurrency(advancePrice)}` : 'اضغط لو العميل دفع قبل ما يبدأ'}
                  </span>
                </div>
                <div className="text-[10px] text-[#8C8C8C] mt-1">
                  {sessionType === 'fixed'
                    ? 'المبلغ بيتحسب بسعر الجلسة كاملة، وبيتخصم من الحساب وقت الإغلاق.'
                    : 'المبلغ بيتحسب بسعر ساعة واحدة، وبيتخصم من الحساب وقت الإغلاق.'}
                </div>
              </button>

              <div>
                <label className="block text-xs text-[#8C8C8C] mb-1">اسم العميل (اختياري):</label>
                <input
                  type="text"
                  placeholder="اسم العميل"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                />
              </div>

              {/* Installed Games preview */}
              <div className="pt-2 border-t border-[#333333]/60">
                <div className="text-[11px] text-[#8C8C8C] font-medium mb-1.5">
                  الألعاب المتاحة ({devGames.length}):
                </div>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {devGames.map((g) => (
                    <span
                      key={g.id}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-[#1A1A1A] border border-[#333333] text-[#DEDEDE]"
                    >
                      {g.title}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={!durationValid}
                className="w-full py-3.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-black/30 transition-colors mt-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>ابدأ الجلسة</span>
              </button>
            </form>
          )}

        </div>

      </div>
    </div>
  );
};
