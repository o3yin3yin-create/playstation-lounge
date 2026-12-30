'use client';

import React from 'react';
import { formatArabicDate, formatArabicTime } from '@/lib/calculations';
import { 
  X, 
  Printer, 
  Receipt, 
  CheckCircle2, 
  Clock, 
  Gamepad2, 
  Coffee, 
  User, 
  Phone,
  Banknote,
  CreditCard,
  Smartphone
} from 'lucide-react';
import { GameSession } from '../../types';
import { formatCurrency, formatMinutes, formatPaymentMethod, hasUnrecordedCafe } from '../../lib/calculations';

interface InvoiceDetailsModalProps {
  session: GameSession;
  onClose: () => void;
}

export const InvoiceDetailsModal: React.FC<InvoiceDetailsModalProps> = ({ session, onClose }) => {
  const handlePrint = () => {
    window.print();
  };

  const formattedDate = formatArabicDate(session.endTime || session.startTime);
  const formattedTime = formatArabicTime(session.endTime || session.startTime);

  const invoiceNumber = session.id.replace('sess-', '').replace('takeaway-', '').slice(-6).toUpperCase();

  return (
    <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full max-w-md max-h-[90vh] flex flex-col bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl overflow-hidden text-[#DEDEDE]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#333333]/70 bg-[#1A1A1A]/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 border border-white/30 text-black">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">فاتورة #{invoiceNumber}</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-white/5 text-black border border-emerald-500/20 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  مدفوع
                </span>
              </div>
              <p className="text-xs text-[#8C8C8C] mt-0.5">
                {formattedDate} • {formattedTime}
              </p>
            </div>
          </div>
          
          <button
            onClick={onClose}
            className="text-[#DEDEDE] hover:text-white p-1.5 rounded-xl hover:bg-[#1F1F1F] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          
          {/* Printable Thermal Receipt Card */}
          <div
            id="thermal-receipt"
            className="p-5 rounded-2xl border border-[#333333] bg-white text-zinc-900 font-mono text-xs space-y-3 shadow-md"
          >
            {/* Store Brand */}
            <div className="text-center border-b border-dashed border-zinc-300 pb-3">
              <h3 className="font-bold text-lg text-black tracking-widest">CLASH</h3>
              <p className="text-[11px] text-zinc-600">صالة بلايستيشن وكافيه</p>
              <div className="text-[10px] text-zinc-500 mt-1">
                فاتورة #{invoiceNumber} • {formattedDate} {formattedTime}
              </div>
            </div>

            {/* Customer & Console Info */}
            <div className="space-y-1.5 border-b border-dashed border-zinc-300 pb-3 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-600">الجهاز:</span>
                <span className="font-bold text-black">{session.deviceName}</span>
              </div>
              {session.customerName && (
                <div className="flex justify-between">
                  <span className="text-zinc-600">العميل:</span>
                  <span className="font-medium text-black">{session.customerName}</span>
                </div>
              )}
              {session.customerPhone && (
                <div className="flex justify-between">
                  <span className="text-zinc-600">التليفون:</span>
                  <span className="font-mono text-zinc-700">{session.customerPhone}</span>
                </div>
              )}
              {session.totalTimeMinutes !== undefined && session.totalTimeMinutes > 0 && (
                <>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">نوع اللعب:</span>
                    <span className="font-medium">{session.mode === 'multi' ? 'مالتي' : 'لاعب واحد'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">مدة اللعب:</span>
                    <span className="font-bold">{formatMinutes(session.totalTimeMinutes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">سعر الساعة:</span>
                    <span className="text-zinc-700">{session.hourlyRate} ج.م/س</span>
                  </div>
                  <div className="flex justify-between pt-1 font-bold text-black">
                    <span>حساب اللعب:</span>
                    <span>{formatCurrency(session.totalTimeCost || 0)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Cafe money whose lines were never recorded (recovered bills). */}
            {hasUnrecordedCafe(session) && (
              <div className="border-b border-dashed border-zinc-300 pb-3 space-y-1.5 text-xs">
                <div className="flex justify-between font-bold text-black">
                  <span>كافيه:</span>
                  <span>{formatCurrency(session.totalOrdersCost || 0)}</span>
                </div>
                <div className="text-[10px] text-zinc-500 leading-5">
                  (بنود الكافيه مش مسجلة على الفاتورة دي — المبلغ محفوظ من سجل التدقيق)
                </div>
              </div>
            )}

            {/* Cafe Items Breakdown */}
            {session.orders && session.orders.length > 0 && (
              <div className="border-b border-dashed border-zinc-300 pb-3 space-y-1.5 text-xs">
                <div className="font-bold text-zinc-800 mb-1">طلبات الكافيه:</div>
                {session.orders.map((ord, idx) => (
                  <div key={idx} className="flex justify-between items-center text-zinc-800">
                    <div>
                      <span className="font-medium">{ord.name}</span>
                      <span className="text-zinc-500 text-[11px] ml-1.5">(x{ord.quantity} @ {ord.price})</span>
                    </div>
                    <span className="font-semibold text-black">{formatCurrency(ord.price * ord.quantity)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold text-black pt-1">
                  <span>إجمالي الكافيه:</span>
                  <span>{formatCurrency(session.totalOrdersCost || 0)}</span>
                </div>
              </div>
            )}

            {/* Calculations & Totals */}
            <div className="space-y-1 text-xs pt-1">
              <div className="flex justify-between text-zinc-600">
                <span>المجموع:</span>
                <span>{formatCurrency((session.totalTimeCost || 0) + (session.totalOrdersCost || 0))}</span>
              </div>
              {session.discount !== undefined && session.discount > 0 && (
                <div className="flex justify-between text-[#A3A3A3] font-semibold">
                  <span>الخصم:</span>
                  <span>- {formatCurrency(session.discount)}</span>
                </div>
              )}
              {(session.paidInAdvance || 0) > 0 && (
                <>
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>مدفوع مقدم:</span>
                    <span>- {formatCurrency(Math.min(session.paidInAdvance || 0, session.grandTotal || 0))}</span>
                  </div>
                  <div className="flex justify-between text-zinc-700 font-bold">
                    <span>اتحصّل عند الإغلاق:</span>
                    <span>{formatCurrency(Math.max(0, (session.grandTotal || 0) - Math.min(session.paidInAdvance || 0, session.grandTotal || 0)))}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-sm font-black text-black border-t-2 border-dashed border-black pt-2">
                <span>الإجمالي النهائي:</span>
                <span>{formatCurrency(session.grandTotal || 0)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-zinc-600 pt-1">
                <span>طريقة الدفع:</span>
                <span className="font-bold uppercase text-zinc-800">
                  {formatPaymentMethod(session.paymentMethod)}
                </span>
              </div>
            </div>

            {/* Receipt Footer */}
            <div className="text-center text-[10px] text-zinc-500 pt-2 border-t border-dashed border-zinc-300">
              شكرًا لزيارتك Clash!
            </div>
          </div>

        </div>

        {/* Modal Actions Footer */}
        <div className="flex gap-2.5 px-6 py-4 border-t border-[#333333]/70 bg-[#1A1A1A]/60">
          <button
            onClick={handlePrint}
            className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] hover:bg-[#2F2F2F] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <Printer className="w-4 h-4 text-white" />
            <span>طباعة الفاتورة</span>
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30 transition-all active:scale-95"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>
  );
};
