'use client';

import React, { useState } from 'react';
import { X, Sliders, ShieldCheck, Clock, Banknote } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';

interface LoungeSettingsModalProps {
  onClose: () => void;
}

export const LoungeSettingsModal: React.FC<LoungeSettingsModalProps> = ({ onClose }) => {
  const { settings, updateSettings } = useLounge();
  const [gracePeriod, setGracePeriod] = useState<number>(settings.gracePeriodMinutes ?? 5);
  const [minCharge, setMinCharge] = useState<number>(settings.minimumCharge ?? 15);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      gracePeriodMinutes: Math.max(0, gracePeriod),
      minimumCharge: Math.max(0, minCharge),
    });
    setSavedSuccess(true);
    setTimeout(() => {
      onClose();
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl overflow-hidden text-[#DEDEDE]">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#333333]/70 bg-[#1A1A1A]/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 border border-white/30 text-black">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Billing & Session Rules</h2>
              <p className="text-xs text-[#8C8C8C] mt-0.5">Grace period & minimum fee</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[#DEDEDE] hover:text-white p-1.5 rounded-xl hover:bg-[#1F1F1F] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSave} className="p-6 space-y-5">
          
          {/* Grace Period Card */}
          <div className="p-4 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-white" />
                <span>Grace Period (Minutes)</span>
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  max="60"
                  required
                  value={gracePeriod}
                  onChange={(e) => setGracePeriod(Number(e.target.value))}
                  className="w-16 p-1.5 rounded-lg bg-[#141414] border border-[#333333] text-white font-mono font-bold text-center text-sm focus:outline-none focus:border-white"
                />
                <span className="text-xs text-[#8C8C8C]">min</span>
              </div>
            </div>
            <p className="text-[11px] text-[#8C8C8C] leading-relaxed">
              If a customer leaves or cancels within this duration, gaming time cost is completely waived (0 EGP).
            </p>
          </div>

          {/* Minimum Charge Card */}
          <div className="p-4 rounded-2xl bg-[#1A1A1A] border border-[#333333]/60 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-white flex items-center gap-2">
                <Banknote className="w-4 h-4 text-white" />
                <span>Minimum Session Fee (EGP)</span>
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  max="500"
                  required
                  value={minCharge}
                  onChange={(e) => setMinCharge(Number(e.target.value))}
                  className="w-20 p-1.5 rounded-lg bg-[#141414] border border-[#333333] text-white font-mono font-bold text-center text-sm focus:outline-none focus:border-white"
                />
                <span className="text-xs text-[#8C8C8C]">EGP</span>
              </div>
            </div>
            <p className="text-[11px] text-[#8C8C8C] leading-relaxed">
              Minimum billing amount applied once the grace period passes, even if the calculated hourly fraction is lower.
            </p>
          </div>

          {/* Buttons */}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30 transition-all active:scale-95"
            >
              {savedSuccess ? 'Saved!' : 'Save Rules'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
