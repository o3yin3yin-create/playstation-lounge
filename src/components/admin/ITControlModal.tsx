'use client';

import React, { useState } from 'react';
import { 
  X, 
  ShieldCheck, 
  Key, 
  Eye, 
  EyeOff, 
  CheckCircle2, 
  AlertCircle,
  Server,
  Lock
} from 'lucide-react';
import { useLounge, clearLocalLoungeCache } from '../../context/LoungeContext';

interface ITControlModalProps {
  onClose: () => void;
}

export const ITControlModal: React.FC<ITControlModalProps> = ({ onClose }) => {
  const { 
    authSettings, 
    updateAdminPassword, 
    updateITPassword 
  } = useLounge();

  const [activeTab, setActiveTab] = useState<'admin_pass' | 'it_pass' | 'system'>('admin_pass');

  // Destructive reset (IT only)
  const [resetMode, setResetMode] = useState<'operational' | 'full' | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Admin password change form
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [adminPassMsg, setAdminPassMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // IT password change form
  const [newITPass, setNewITPass] = useState('');
  const [confirmITPass, setConfirmITPass] = useState('');
  const [itPassMsg, setITPassMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Toggle show password
  const [showAdminCurrent, setShowAdminCurrent] = useState(false);
  const [showITCurrent, setShowITCurrent] = useState(false);

  const handleUpdateAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminPassMsg(null);

    if (newAdminPass.length < 3) {
      setAdminPassMsg({ type: 'error', text: 'كلمة السر لازم 3 حروف على الأقل.' });
      return;
    }

    if (newAdminPass !== confirmAdminPass) {
      setAdminPassMsg({ type: 'error', text: 'كلمتين السر مش زي بعض.' });
      return;
    }

    const ok = await updateAdminPassword(newAdminPass);
    if (ok) {
      setAdminPassMsg({ type: 'success', text: 'كلمة سر الأدمن اتحدثت ووصلت لكل الأجهزة!' });
      setNewAdminPass('');
      setConfirmAdminPass('');
    } else {
      setAdminPassMsg({ type: 'error', text: 'فشل تحديث كلمة سر الأدمن على السيرفر.' });
    }
  };

  const handleUpdateITPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setITPassMsg(null);

    if (newITPass.length < 3) {
      setITPassMsg({ type: 'error', text: 'كلمة سر IT لازم 3 حروف على الأقل.' });
      return;
    }

    if (newITPass !== confirmITPass) {
      setITPassMsg({ type: 'error', text: 'كلمتين السر مش زي بعض.' });
      return;
    }

    const ok = await updateITPassword(newITPass);
    if (ok) {
      setITPassMsg({ type: 'success', text: 'كلمة سر IT اتحدثت.' });
      setNewITPass('');
      setConfirmITPass('');
    } else {
      setITPassMsg({ type: 'error', text: 'فشل تحديث كلمة سر IT على السيرفر.' });
    }
  };


  const runReset = async () => {
    if (!resetMode) return;
    setResetBusy(true);
    setResetMsg(null);
    try {
      const res = await fetch('/api/admin/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ mode: resetMode, password: resetPassword, confirm: resetConfirm }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setResetMsg({ type: 'error', text: data?.error || 'التصفير فشل.' });
        return;
      }
      // Save the pre-wipe snapshot locally before anything else.
      try {
        const blob = new Blob([JSON.stringify(data.backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `clash-backup-before-reset-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch {
        /* download blocked: the reset already ran */
      }
      // The numbers on this screen come from the browser's copy of the state,
      // so it is dropped before the reload: nothing from before the wipe can be
      // shown (or pushed back) afterwards.
      clearLocalLoungeCache();
      setResetMsg({
        type: 'success',
        text:
          resetMode === 'full'
            ? 'الداتا بيز اتمسحت بالكامل والموقع رجع لحالته الأولى. الباك أب نزل على الجهاز.'
            : 'التصفير تم: الجلسات والفواتير والمصاريف والصيانة والبطولات والعملاء اتمسحوا، والمنيو والأجهزة والألعاب والإعدادات فضلوا. الباك أب نزل على الجهاز.',
      });
      setResetPassword('');
      setResetConfirm('');
      setResetMode(null);
      setTimeout(() => window.location.reload(), 2500);
    } catch {
      setResetMsg({ type: 'error', text: 'مشكلة اتصال بالسيرفر.' });
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl overflow-hidden text-[#DEDEDE]">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#333333]/70 bg-[#1A1A1A]/60">
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--clash-primary-subtle)',
                borderColor: 'var(--clash-primary-glow)',
                color: 'var(--clash-primary)',
              }}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">لوحة تحكم IT</h2>
                <span
                  className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full text-black badge-it"
                  style={{ backgroundColor: 'var(--clash-primary)' }}
                >
                  سوبر أدمن
                </span>
              </div>
              <p className="text-xs text-[#8C8C8C] mt-0.5">إدارة الأمان وكلمات السر والصلاحيات</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[#DEDEDE] hover:text-white p-1.5 rounded-xl hover:bg-[#1F1F1F] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#333333]/60 bg-[#1A1A1A] p-1.5 gap-1 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('admin_pass')}
            className={`flex-1 py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'admin_pass'
                ? 'bg-[#1A1A1A] text-white border border-[#333333]'
                : 'text-[#8C8C8C] hover:text-white'
            }`}
          >
            <Key className="w-3.5 h-3.5 text-white" />
            <span>كلمة سر الأدمن</span>
          </button>

          <button
            onClick={() => setActiveTab('it_pass')}
            className={`flex-1 py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'it_pass'
                ? 'bg-[#1A1A1A] text-white border border-[#333333]'
                : 'text-[#8C8C8C] hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5 text-white" />
            <span>كلمة سر IT</span>
          </button>

          <button
            onClick={() => setActiveTab('system')}
            className={`flex-1 py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'system'
                ? 'bg-[#1A1A1A] text-white border border-[#333333]'
                : 'text-[#8C8C8C] hover:text-white'
            }`}
          >
            <Server className="w-3.5 h-3.5 text-white" />
            <span>حالة النظام</span>
          </button>
        </div>

        {/* Tab 1: Manage Admin Password */}
        {activeTab === 'admin_pass' && (
          <div className="p-6 space-y-5">
            {/* Current Admin Password Banner */}
            <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60">
              <span className="text-[11px] text-[#8C8C8C] block">كلمة سر الأدمن الحالية:</span>
              <span className="text-xs font-semibold text-white">
                متخزنة مشفّرة على السيرفر ومش بتتبعت لأي شاشة.
              </span>
            </div>

            {/* Change Admin Password Form */}
            <form onSubmit={handleUpdateAdminPassword} className="space-y-4">
              <div className="text-xs text-[#8C8C8C]">
                بصفتك IT، تقدر تغيّر كلمة سر الأدمن/الكاشير من هنا. الكلمة الجديدة بتشتغل فورًا على كل شاشات الصالة.
              </div>

              {adminPassMsg && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                    adminPassMsg.type === 'success'
                      ? 'bg-white/5 border border-white/20 text-black'
                      : 'bg-rose-500/10 border border-rose-500/30 text-[#F87171]'
                  }`}
                >
                  {adminPassMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{adminPassMsg.text}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#DEDEDE]">كلمة سر الأدمن الجديدة:</label>
                <input
                  type="text"
                  required
                  placeholder="كلمة سر الأدمن الجديدة"
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#DEDEDE]">أكد كلمة سر الأدمن:</label>
                <input
                  type="text"
                  required
                  placeholder="أكد كلمة سر الأدمن"
                  value={confirmAdminPass}
                  onChange={(e) => setConfirmAdminPass(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-white hover:bg-[#E5E5E5] text-black font-bold text-xs shadow-md shadow-black/30 transition-all active:scale-95"
              >
                احفظ كلمة سر الأدمن
              </button>
            </form>
          </div>
        )}

        {/* Tab 2: Manage IT Password */}
        {activeTab === 'it_pass' && (
          <div className="p-6 space-y-5">
            {/* Current IT Password Banner */}
            <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60">
              <span className="text-[11px] text-[#8C8C8C] block">كلمة سر IT الحالية:</span>
              <span className="text-xs font-semibold text-white">
                متخزنة مشفّرة على السيرفر ومش بتتبعت لأي شاشة.
              </span>
            </div>

            {/* Change IT Password Form */}
            <form onSubmit={handleUpdateITPassword} className="space-y-4">
              <div className="text-xs text-[#8C8C8C]">
                غيّر كلمة سر IT سوبر أدمن. خليها في مكان آمن.
              </div>

              {itPassMsg && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                    itPassMsg.type === 'success'
                      ? 'bg-white/5 border border-white/20 text-black'
                      : 'bg-rose-500/10 border border-rose-500/30 text-[#F87171]'
                  }`}
                >
                  {itPassMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{itPassMsg.text}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#DEDEDE]">كلمة سر IT الجديدة:</label>
                <input
                  type="text"
                  required
                  placeholder="كلمة سر IT الجديدة"
                  value={newITPass}
                  onChange={(e) => setNewITPass(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#DEDEDE]">أكد كلمة سر IT:</label>
                <input
                  type="text"
                  required
                  placeholder="أكد كلمة سر IT"
                  value={confirmITPass}
                  onChange={(e) => setConfirmITPass(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-white hover:bg-[#E5E5E5] text-black font-bold text-xs shadow-md shadow-black/30 transition-all active:scale-95"
              >
                احفظ كلمة سر IT
              </button>
            </form>
          </div>
        )}

        {/* Tab 3: System Status */}
        {activeTab === 'system' && (
          <div className="p-6 space-y-4">
            <div className="space-y-2">
              <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60 flex items-center justify-between text-xs">
                <span className="text-[#8C8C8C]">الدور الحالي:</span>
                <span className="font-bold text-white">IT (سوبر أدمن)</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60 flex items-center justify-between text-xs">
                <span className="text-[#8C8C8C]">قاعدة البيانات المركزية:</span>
                <span className="font-bold text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-pulse" />
                  متزامن (data/lounge-db.json)
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60 flex items-center justify-between text-xs">
                <span className="text-[#8C8C8C]">المزامنة اللحظية:</span>
                <span className="font-bold text-white">شغالة SSE + BroadcastChannel</span>
              </div>
            </div>


            <div className="mt-2 p-4 rounded-2xl border border-[#F87171]/40 bg-[#F87171]/5 space-y-3">
              <div className="flex items-center gap-2 text-[#F87171]">
                <AlertCircle className="w-4 h-4" />
                <span className="text-xs font-bold">منطقة الخطر — مش بترجع</span>
              </div>
              <p className="text-[11px] text-[#D4D4D4] leading-relaxed">
                التصفير بيمسح بيانات نهائيًا ومش ممكن التراجع عنه. بننزّل نسخة JSON من الحالة الحالية على جهازك
                تلقائيًا قبل التنفيذ.
              </p>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => { setResetMode('operational'); setResetMsg(null); }}
                  className={`py-2.5 rounded-full border text-xs font-bold transition-colors ${
                    resetMode === 'operational'
                      ? 'border-[#F87171] bg-[#F87171] text-black'
                      : 'border-[#F87171]/40 bg-[#1A1A1A] text-[#F87171] hover:bg-[#F87171]/10'
                  }`}
                >
                  تصفير الحركة (جلسات، فواتير، مصاريف، صيانة، بطولات، عملاء)
                </button>
                <button
                  type="button"
                  onClick={() => { setResetMode('full'); setResetMsg(null); }}
                  className={`py-2.5 rounded-full border text-xs font-bold transition-colors ${
                    resetMode === 'full'
                      ? 'border-[#F87171] bg-[#F87171] text-black'
                      : 'border-[#F87171]/40 bg-[#1A1A1A] text-[#F87171] hover:bg-[#F87171]/10'
                  }`}
                >
                  مسح الداتا بيز بالكامل (الموقع يرجع لحالته الأولى)
                </button>
              </div>

              {resetMode && (
                <div className="space-y-2 pt-1">
                  <input
                    type="password"
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                    placeholder="كلمة سر التصفير"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-xs text-white focus:outline-none focus:border-[#F87171]"
                  />
                  <input
                    type="text"
                    value={resetConfirm}
                    onChange={(e) => setResetConfirm(e.target.value)}
                    placeholder="اكتب: امسح"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-xs text-white focus:outline-none focus:border-[#F87171]"
                  />
                  <button
                    type="button"
                    disabled={resetBusy || resetConfirm.trim() !== 'امسح' || !resetPassword}
                    onClick={runReset}
                    className={`w-full py-3 rounded-full text-xs font-bold transition-colors ${
                      resetBusy || resetConfirm.trim() !== 'امسح' || !resetPassword
                        ? 'bg-[#1A1A1A] text-[#8C8C8C] cursor-not-allowed border border-[#333333]/60'
                        : 'bg-[#F87171] text-black hover:bg-[#EF4444]'
                    }`}
                  >
                    {resetBusy ? 'بينفّذ...' : resetMode === 'full' ? 'امسح الداتا بيز نهائيًا' : 'نفّذ التصفير'}
                  </button>
                </div>
              )}

              {resetMsg && (
                <div
                  className={`text-[11px] rounded-xl px-3 py-2 ${
                    resetMsg.type === 'success' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-[#F87171]/10 text-[#F87171]'
                  }`}
                >
                  {resetMsg.text}
                </div>
              )}
            </div>

            <div className="pt-2 text-center">
              <button
                onClick={onClose}
                className="px-6 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] hover:bg-[#1F1F1F] text-white font-semibold text-xs transition-colors"
              >
                تم
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
