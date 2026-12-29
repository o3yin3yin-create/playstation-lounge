'use client';

import React, { useState } from 'react';
import { formatArabicDate, formatArabicTime } from '@/lib/calculations';
import { 
  X, 
  Printer, 
  Receipt, 
  Check,
  Banknote,
  Smartphone,
  CreditCard
} from 'lucide-react';
import { GameSession } from '../../types';
import { useLounge } from '../../context/LoungeContext';
import { NumericInput } from '../shared/NumericInput';
import { calculateSessionLiveStats, formatCurrency, formatMinutes } from '../../lib/calculations';

interface CheckoutModalProps {
  session: GameSession;
  onClose: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({ session, onClose }) => {
  const { endSession, settings } = useLounge();
  const [discount, setDiscount] = useState<number>(session.discount || 0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'vodafone_cash'>('cash');
  const [isCompleted, setIsCompleted] = useState(false);

  const stats = calculateSessionLiveStats({ ...session, discount }, undefined, settings);
  // Only the part of the advance that this bill can absorb is deducted; a
  // customer who paid a full hour and left inside the grace period is not
  // charged again, and the bill never shows a negative remainder.
  const advanceApplied = Math.min(session.paidInAdvance || 0, stats.grandTotal);
  const balanceDue = Math.max(0, stats.grandTotal - advanceApplied);

  const handleCheckout = () => {
    const res = endSession({
      sessionId: session.id,
      discount,
      paymentMethod,
    });
    if (res) {
      setIsCompleted(true);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
      <div className="w-full max-w-md max-h-[85vh] flex flex-col bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl overflow-hidden text-[#DEDEDE]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#333333]/70 bg-[#1A1A1A]/60">
          <div>
            <h2 className="text-base font-bold text-white">
              {isCompleted ? 'الجلسة خلصت' : 'حساب الجلسة'}
            </h2>
            <p className="text-xs text-[#8C8C8C] mt-0.5">
              {session.deviceName} • {session.customerName || 'عميل'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-[#DEDEDE] hover:text-white p-1.5 rounded-xl hover:bg-[#1F1F1F] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          
          {/* Minimal Thermal Receipt */}
          <div
            id="thermal-receipt"
            className="p-5 rounded-2xl border border-[#333333] bg-white text-zinc-900 font-mono text-xs space-y-3 shadow-sm"
          >
            <div className="text-center border-b border-dashed border-zinc-300 pb-3">
              <h3 className="font-bold text-base text-black tracking-wider">CLASH</h3>
              <p className="text-[11px] text-zinc-600">PlayStation Lounge & Cafe</p>
              <div className="text-[10px] text-zinc-500 mt-0.5">
                {formatArabicDate(new Date())} - {formatArabicTime(new Date())}
              </div>
            </div>

            <div className="space-y-1.5 border-b border-dashed border-zinc-300 pb-3 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-600">الجهاز:</span>
                <span className="font-bold text-black">{session.deviceName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">النوع:</span>
                <span className="font-medium">{session.mode === 'multi' ? 'مالتي' : 'فردي'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">المدة:</span>
                <span className="font-bold">{formatMinutes(stats.exactMinutes)}</span>
              </div>
              <div className="flex justify-between pt-1 font-bold text-black items-center">
                <span>حساب اللعب:</span>
                <span className="flex items-center gap-1.5">
                  {stats.appliedRule === 'grace_period' && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      فترة السماح (مجانًا)
                    </span>
                  )}
                  {stats.appliedRule === 'minimum_charge' && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-700">
                      أقل حساب مطبّق
                    </span>
                  )}
                  <span>{formatCurrency(stats.timeCost)}</span>
                </span>
              </div>
            </div>

            {session.orders.length > 0 && (
              <div className="border-b border-dashed border-zinc-300 pb-3 space-y-1 text-xs">
                <div className="font-semibold text-zinc-700 mb-1">طلبات الكافيه:</div>
                {session.orders.map((ord, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span className="text-zinc-800">
                      {ord.name} (x{ord.quantity})
                    </span>
                    <span className="font-medium">{formatCurrency(ord.price * ord.quantity)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold text-black pt-1">
                  <span>إجمالي الكافيه:</span>
                  <span>{formatCurrency(stats.ordersCost)}</span>
                </div>
              </div>
            )}

            <div className="space-y-1 text-xs pt-1">
              <div className="flex justify-between text-zinc-600">
                <span>المجموع:</span>
                <span>{formatCurrency(stats.timeCost + stats.ordersCost)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#A3A3A3] font-semibold">
                  <span>الخصم:</span>
                  <span>- {formatCurrency(discount)}</span>
                </div>
              )}
              {advanceApplied > 0 && (
                <>
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>مدفوع مقدم:</span>
                    <span>- {formatCurrency(advanceApplied)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-700 font-bold">
                    <span>المطلوب دفعه الآن:</span>
                    <span>{formatCurrency(balanceDue)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-sm font-black text-black border-t-2 border-dashed border-black pt-2">
                <span>الإجمالي النهائي:</span>
                <span>{formatCurrency(stats.grandTotal)}</span>
              </div>
            </div>

            <div className="text-center text-[10px] text-zinc-500 pt-2 border-t border-dashed border-zinc-300">
              شكرًا إنك لعبت في Clash!
            </div>
          </div>

          {/* Checkout Controls */}
          {!isCompleted && (
            <div className="space-y-4">
              {/* Discount Input */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#1A1A1A] border border-[#333333]">
                <div>
                  <span className="text-xs font-medium text-[#DEDEDE] block">الخصم (ج.م):</span>
                  <span className="text-[10px] text-[#8C8C8C]">Max: {formatCurrency(stats.timeCost + stats.ordersCost)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <NumericInput
                    min={0}
                    max={stats.timeCost + stats.ordersCost}
                    value={discount}
                    onNumberChange={setDiscount}
                    className="w-20 px-2.5 py-1 rounded-xl bg-[#141414] border border-[#333333] text-center text-xs font-bold text-white focus:outline-none focus:border-white"
                  />
                  <span className="text-xs text-[#8C8C8C]">ج.م</span>
                </div>
              </div>

              {advanceApplied > 0 && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/40 text-xs space-y-1">
                  <div className="flex justify-between text-emerald-300 font-bold">
                    <span>مدفوع مقدم (اتحصّل عند فتح الجلسة):</span>
                    <span>{formatCurrency(advanceApplied)}</span>
                  </div>
                  <div className="flex justify-between text-white font-black">
                    <span>الباقي المطلوب عند الإغلاق:</span>
                    <span>{formatCurrency(balanceDue)}</span>
                  </div>
                </div>
              )}

              {/* Payment Method */}
              <div>
                <label className="block text-xs font-semibold text-[#8C8C8C] mb-2">طريقة الدفع:</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`py-2 rounded-xl border text-xs font-medium transition-colors ${
                      paymentMethod === 'cash'
                        ? 'border-white bg-white text-black font-bold shadow-sm shadow-black/30'
                        : 'border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white'
                    }`}
                  >
                    كاش
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('vodafone_cash')}
                    className={`py-2 rounded-xl border text-xs font-medium transition-colors ${
                      paymentMethod === 'vodafone_cash'
                        ? 'border-white bg-white text-black font-bold shadow-sm shadow-black/30'
                        : 'border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white'
                    }`}
                  >
                    فودافون كاش
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`py-2 rounded-xl border text-xs font-medium transition-colors ${
                      paymentMethod === 'card'
                        ? 'border-white bg-white text-black font-bold shadow-sm shadow-black/30'
                        : 'border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white'
                    }`}
                  >
                    كارت
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#333333]/70 flex items-center justify-between gap-3 bg-[#1A1A1A]/60">
          <button
            onClick={handlePrint}
            className="py-2.5 px-4 rounded-full border border-[#333333] bg-[#1A1A1A] hover:bg-[#2E2E2E] text-[#DEDEDE] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة</span>
          </button>

          {!isCompleted ? (
            <button
              onClick={handleCheckout}
              className="py-2.5 px-6 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold flex items-center gap-1.5 shadow-md shadow-black/30 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Complete & Pay ({formatCurrency(stats.grandTotal)})</span>
            </button>
          ) : (
            <button
              onClick={onClose}
              className="py-2.5 px-6 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold transition-colors"
            >
              إغلاق
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
