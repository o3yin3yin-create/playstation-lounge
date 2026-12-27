'use client';

import React, { useState } from 'react';
import { X, ArrowLeftRight, Check } from 'lucide-react';
import { GameSession } from '../../types';
import { useLounge } from '../../context/LoungeContext';

interface TransferSessionModalProps {
  session: GameSession;
  onClose: () => void;
}

export const TransferSessionModal: React.FC<TransferSessionModalProps> = ({ session, onClose }) => {
  const { devices, transferSession } = useLounge();
  const [targetDeviceId, setTargetDeviceId] = useState<string>('');

  const availableDevices = devices.filter(
    (d) => d.status === 'available' && d.id !== session.deviceId
  );

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetDeviceId) return;
    transferSession(session.id, targetDeviceId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
      <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl overflow-hidden text-[#DEDEDE]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#333333]/70 bg-[#1A1A1A]/60">
          <div>
            <h2 className="text-base font-bold text-white">Transfer Session</h2>
            <p className="text-xs text-[#8C8C8C] mt-0.5">{session.deviceName}</p>
          </div>
          <button
            onClick={onClose}
            className="text-[#DEDEDE] hover:text-white p-1.5 rounded-xl hover:bg-[#1F1F1F] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleTransfer} className="p-6 space-y-4">
          <p className="text-xs text-[#8C8C8C]">
            Select an available device to move the active timer and orders to.
          </p>

          <div>
            <label className="block text-xs font-semibold text-[#DEDEDE] mb-2">
              Available Devices:
            </label>

            {availableDevices.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#1A1A1A] border border-[#333333] text-[#8C8C8C] text-xs text-center">
                No other devices are currently available
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {availableDevices.map((dev) => (
                  <label
                    key={dev.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between cursor-pointer transition-colors ${
                      targetDeviceId === dev.id
                        ? 'border-white bg-[#1A1A1A] text-white shadow-sm shadow-white/20/20'
                        : 'border-[#333333] hover:bg-[#1A1A1A] text-[#DEDEDE]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="targetDevice"
                        value={dev.id}
                        checked={targetDeviceId === dev.id}
                        onChange={(e) => setTargetDeviceId(e.target.value)}
                        className="text-white focus:ring-0"
                      />
                      <div>
                        <div className="text-xs font-semibold text-white">{dev.name}</div>
                        <div className="text-[11px] text-[#8C8C8C]">{dev.type}</div>
                      </div>
                    </div>
                    <div className="text-xs font-medium text-white">
                      {session.mode === 'single' ? dev.hourlyRateSingle : dev.hourlyRateMulti} EGP/h
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={!targetDeviceId}
              className={`w-full py-3 rounded-full font-bold text-xs flex items-center justify-center gap-2 transition-colors ${
                targetDeviceId
                  ? 'bg-white hover:bg-[#E5E5E5] text-black shadow-md shadow-black/30'
                  : 'bg-[#1A1A1A] text-[#8C8C8C]/50 border border-[#333333]/40 cursor-not-allowed'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>Confirm Transfer</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
