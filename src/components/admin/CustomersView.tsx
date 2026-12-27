'use client';

import React, { useState } from 'react';
import { Users, Plus, Search, Minus } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { formatCurrency } from '../../lib/calculations';

const fmtStamp = (value?: string) => {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#4D4D4D]/60">
        <div>
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              Clash<span className="text-[#F25623]">.</span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Customers</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            Loyalty points are earned when a session is closed: 10 points per hour played
          </p>
        </div>

        <button
          onClick={() => setShowAdd(true)}
          className="px-4 py-2.5 rounded-full bg-[#F25623] hover:bg-[#E04816] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-[#F25623]/25 transition-all active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>Add Customer</span>
        </button>
      </div>

      <div className="relative w-full">
        <Search className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-3" />
        <input
          type="text"
          placeholder="Search by name or phone..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pr-3 pl-10 py-2.5 rounded-xl bg-[#1E1E1E] border border-[#4D4D4D] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-[#F25623]"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-3xl bg-[#1E1E1E] border border-dashed border-[#4D4D4D] text-center text-xs text-[#8C8C8C]">
          <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
          No customers yet. A customer is added automatically when a session with a phone number is closed.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((c) => (
            <div key={c.id} className="p-5 rounded-3xl bg-[#1E1E1E] border border-[#4D4D4D] shadow-xl space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-white">{c.name}</h3>
                  <p className="text-[11px] text-[#8C8C8C] mt-0.5">
                    {c.phone} · last visit {fmtStamp(c.lastVisit)}
                  </p>
                </div>
                <span className="text-xs font-black text-[#F25623] bg-[#F25623]/10 border border-[#F25623]/25 px-2.5 py-1 rounded-full">
                  {c.points} pts
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-2xl bg-[#242424] border border-[#4D4D4D]/60">
                  <span className="block text-[#8C8C8C] text-[10px]">Hours played</span>
                  <span className="font-bold text-white">{c.totalHours}</span>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#242424] border border-[#4D4D4D]/60">
                  <span className="block text-[#8C8C8C] text-[10px]">Total spent</span>
                  <span className="font-bold text-white">{formatCurrency(c.totalSpent)}</span>
                </div>
              </div>

              {(() => {
                const history = historyFor(c.phone);
                if (history.length === 0) return null;
                return (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-[#8C8C8C]">
                      {history.length} closed visits · last one{' '}
                      {new Date(history[0].endTime || history[0].startTime).toLocaleDateString()}
                    </div>
                    {history.slice(0, 3).map((visit) => (
                      <div
                        key={visit.id}
                        className="flex items-center justify-between text-[10px] px-2.5 py-1 rounded-lg bg-[#242424]/70 border border-[#4D4D4D]/40"
                      >
                        <span className="text-[#8C8C8C]">
                          {new Date(visit.endTime || visit.startTime).toLocaleDateString()} · {visit.deviceName}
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
                  placeholder="Points"
                  value={pointsInput[c.id] || ''}
                  onChange={(e) => setPointsInput((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  className="w-20 px-2.5 py-1.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-center text-xs font-bold text-white focus:outline-none focus:border-[#F25623]"
                />
                <button
                  onClick={() => handleAdjust(c.id, 1)}
                  className="px-3 py-1.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-emerald-400 hover:bg-emerald-600 hover:text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                  title="Add points"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
                <button
                  onClick={() => handleAdjust(c.id, -1)}
                  className="px-3 py-1.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-rose-400 hover:bg-rose-600 hover:text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                  title="Redeem points"
                >
                  <Minus className="w-3 h-3" /> Redeem
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="w-full max-w-sm bg-[#1E1E1E] rounded-3xl border border-[#4D4D4D] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#4D4D4D]/60">
              <h3 className="text-base font-bold text-white">Add Customer</h3>
              <button onClick={() => setShowAdd(false)} className="text-[#8C8C8C] hover:text-white p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Name:</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-xs focus:outline-none focus:border-[#F25623]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Phone:</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-xs focus:outline-none focus:border-[#F25623]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#4D4D4D] bg-[#242424] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-[#F25623] hover:bg-[#E04816] text-white text-xs font-bold"
                >
                  Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
