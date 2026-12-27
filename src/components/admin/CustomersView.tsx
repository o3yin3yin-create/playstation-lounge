'use client';

import React, { useState } from 'react';
import { formatArabicDate, formatArabicDateTime } from '@/lib/calculations';
import { Users, Plus, Search, Minus } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { formatCurrency } from '../../lib/calculations';

const fmtStamp = (value?: string) => {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return formatArabicDateTime(d);
};

export const CustomersView: React.FC = () => {
  const { customers, sessions, addCustomer, adjustCustomerPoints } = useLounge();
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pointsInput, setPointsInput] = useState<{ [id: string]: string }>({});

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.phone.includes(query)
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    addCustomer(name.trim(), phone.trim());
    setName('');
    setPhone('');
    setShowAdd(false);
  };

  const handleAdjust = (id: string, sign: 1 | -1) => {
    const raw = parseInt(pointsInput[id] || '', 10);
    if (!Number.isFinite(raw) || raw <= 0) return;
    adjustCustomerPoints(id, sign * raw);
    setPointsInput((prev) => ({ ...prev, [id]: '' }));
  };

  // Visits are the closed sessions that carried this phone number.
  const historyFor = (phone: string) =>
    sessions
      .filter((s) => s.status === 'completed' && s.customerPhone === phone)
      .sort(
        (a, b) =>
          new Date(b.endTime || b.startTime).getTime() -
          new Date(a.endTime || a.startTime).getTime()
      );

  return (
    <div className="space-y-6 text-[#DEDEDE]">
      <div dir="ltr" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#333333]/60">
        <div dir="ltr" className="text-left">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              <span dir="ltr" className="inline-block">Clash<span className="text-white">.</span></span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">العملاء</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            نقاط الولاء بتتضاف لما الجلسة تتقفل: 10 نقاط لكل ساعة لعب
          </p>
        </div>

        <button
          onClick={() => setShowAdd(true)}
          className="px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-black/30 transition-all active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة عميل</span>
        </button>
      </div>

      <div className="relative w-full">
        <Search className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-3" />
        <input
          type="text"
          placeholder="دور بالاسم أو التليفون..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pr-3 pl-10 py-2.5 rounded-xl bg-[#141414] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-3xl bg-[#141414] border border-dashed border-[#333333] text-center text-xs text-[#8C8C8C]">
          <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
          مفيش عملاء لسه. العميل بيتضاف تلقائي لما تقفل جلسة برقم تليفون.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((c) => (
            <div key={c.id} className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-white">{c.name}</h3>
                  <p className="text-[11px] text-[#8C8C8C] mt-0.5">
                    {c.phone} · آخر زيارة {fmtStamp(c.lastVisit)}
                  </p>
                </div>
                <span className="text-xs font-black text-black bg-white/5 border border-white/25 px-2.5 py-1 rounded-full">
                  {c.points} نقطة
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60">
                  <span className="block text-[#8C8C8C] text-[10px]">ساعات اللعب</span>
                  <span className="font-bold text-white">{c.totalHours}</span>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60">
                  <span className="block text-[#8C8C8C] text-[10px]">إجمالي المصروف</span>
                  <span className="font-bold text-white">{formatCurrency(c.totalSpent)}</span>
                </div>
              </div>

              {(() => {
                const history = historyFor(c.phone);
                if (history.length === 0) return null;
                return (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-[#8C8C8C]">
                      {history.length} زيارة مقفولة · آخرها{' '}
                      {formatArabicDate(new Date(history[0].endTime || history[0].startTime))}
                    </div>
                    {history.slice(0, 3).map((visit) => (
                      <div
                        key={visit.id}
                        className="flex items-center justify-between text-[10px] px-2.5 py-1 rounded-lg bg-[#1A1A1A]/70 border border-[#333333]/40"
                      >
                        <span className="text-[#8C8C8C]">
                          {formatArabicDate(new Date(visit.endTime || visit.startTime))} · {visit.deviceName}
                        </span>
                        <span className="text-white font-bold">{formatCurrency(visit.grandTotal || 0)}</span>
                      </div>
                    ))}
                  </div>
                );
              })()}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min="1"
                  placeholder="النقاط"
                  value={pointsInput[c.id] || ''}
                  onChange={(e) => setPointsInput((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  className="w-20 px-2.5 py-1.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-center text-xs font-bold text-white focus:outline-none focus:border-white"
                />
                <button
                  onClick={() => handleAdjust(c.id, 1)}
                  className="px-3 py-1.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white hover:bg-emerald-600 hover:text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                  title="إضافة نقاط"
                >
                  <Plus className="w-3 h-3" /> إضافة
                </button>
                <button
                  onClick={() => handleAdjust(c.id, -1)}
                  className="px-3 py-1.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-[#F87171] hover:bg-rose-600 hover:text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                  title="استبدال نقاط"
                >
                  <Minus className="w-3 h-3" /> استبدال
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="w-full max-w-sm bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">إضافة عميل</h3>
              <button onClick={() => setShowAdd(false)} className="text-[#8C8C8C] hover:text-white p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">الاسم:</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">التليفون:</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold"
                >
                  إضافة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
