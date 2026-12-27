'use client';

import React, { useState } from 'react';
import { Wrench, Plus, Check } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { NumericInput } from '../shared/NumericInput';
import { formatCurrency, formatArabicDateTime, formatItemCount } from '../../lib/calculations';
import { MaintenanceItem } from '../../types';

export const MaintenanceView: React.FC = () => {
  const { devices, maintenance, addMaintenanceLog, resolveMaintenanceLog } = useLounge();
  const [showModal, setShowModal] = useState(false);
  const [deviceId, setDeviceId] = useState(devices[0]?.id || '');
  const [itemType, setItemType] = useState<MaintenanceItem['itemType']>('controller');
  const [issue, setIssue] = useState('');
  const [cost, setCost] = useState<number>(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const dev = devices.find((d) => d.id === deviceId);
    if (!dev || !issue) return;

    addMaintenanceLog({
      deviceId,
      deviceName: dev.name,
      itemType,
      issue,
      cost,
      status: 'pending',
    });

    setIssue('');
    setCost(0);
    setShowModal(false);
  };

  const pendingList = maintenance.filter((m) => m.status === 'pending');
  const repairedList = maintenance.filter((m) => m.status === 'repaired');
  const totalCost = maintenance.reduce((sum, m) => sum + m.cost, 0);

  return (
    <div className="space-y-6 text-[#DEDEDE]">
      {/* Header */}
      <div dir="ltr" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#333333]/60">
        <div dir="ltr" className="text-left">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              <span dir="ltr" className="inline-block">Clash<span className="text-white">.</span></span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">صيانة</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            سجّل الأعطال وتابع تكاليف إصلاح الديرات والأجهزة والشاشات
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-black/30 transition-all active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>سجّل عطل</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl">
          <div className="text-xs font-bold text-[#A3A3A3] mb-1">في الصيانة</div>
          <div className="text-2xl font-black text-white">{formatItemCount(pendingList.length)}</div>
          <p className="text-[11px] text-[#8C8C8C] mt-1">تحت الفحص أو الإصلاح</p>
        </div>

        <div className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl">
          <div className="text-xs font-bold text-white mb-1">اتصلحت</div>
          <div className="text-2xl font-black text-white">{formatItemCount(repairedList.length)}</div>
          <p className="text-[11px] text-[#8C8C8C] mt-1">جاهز للاستخدام</p>
        </div>

        <div className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl">
          <div className="text-xs font-bold text-white mb-1">إجمالي تكلفة الصيانة</div>
          <div className="text-2xl font-black text-white">{formatCurrency(totalCost)}</div>
          <p className="text-[11px] text-[#8C8C8C] mt-1">قطع غيار ومصنعية</p>
        </div>
      </div>

      {/* Pending Maintenance List */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-white">أعطال شغالة:</h3>

        {pendingList.length === 0 ? (
          <div className="p-8 rounded-3xl bg-[#141414] border border-dashed border-[#333333] text-center text-xs text-[#8C8C8C]">
            مفيش أعطال مسجلة دلوقتي
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingList.map((item) => (
              <div
                key={item.id}
                className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-white">{item.deviceName}</h4>
                    <span className="text-xs text-white font-semibold mt-0.5 inline-block">
                      {item.itemType === 'controller' ? 'دراع' : item.itemType === 'console' ? 'جهاز' : 'شاشة وكابلات'}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-white bg-[#1A1A1A] px-3 py-1 rounded-full border border-[#333333]">
                    {formatCurrency(item.cost)}
                  </span>
                </div>

                <p className="text-xs text-[#DEDEDE] bg-[#1A1A1A] p-3 rounded-2xl border border-[#333333]/60">
                  {item.issue}
                </p>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-[#8C8C8C]">{formatArabicDateTime(item.createdAt)}</span>
                  <button
                    onClick={() => resolveMaintenanceLog(item.id)}
                    className="px-4 py-2 rounded-full border border-[#333333] bg-[#1A1A1A] hover:bg-emerald-600 hover:text-white hover:border-emerald-600 text-[#DEDEDE] text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>اتصلحت</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL */}
      {showModal && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">سجّل عطل</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-[#8C8C8C] hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">الجهاز:</label>
                <select
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                >
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">القطعة:</label>
                  <select
                    value={itemType}
                    onChange={(e) => setItemType(e.target.value as MaintenanceItem['itemType'])}
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                  >
                    <option value="controller">دراع</option>
                    <option value="console">جهاز</option>
                    <option value="screen">شاشة</option>
                    <option value="hdmi">كابلات ووصلات</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">التكلفة (ج.م):</label>
                  <NumericInput
                    min={0}
                    value={cost}
                    onNumberChange={setCost}
                    placeholder="0"
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-sm font-bold focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">وصف العطل:</label>
                <textarea
                  required
                  rows={3}
                  placeholder="اكتب العطل..."
                  value={issue}
                  onChange={(e) => setIssue(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30"
                >
                  احفظ العطل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
