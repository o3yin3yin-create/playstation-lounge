'use client';

import React, { useState } from 'react';
import { Pencil, Coffee, Clock } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { Device, GameSession } from '../../types';
import { calculateSessionLiveStats, formatMinutes } from '../../lib/calculations';
import { DeviceDetailsModal } from './DeviceDetailsModal';
import { AddOrderModal } from '../admin/AddOrderModal';
import { TransferSessionModal } from '../admin/TransferSessionModal';
import { CheckoutModal } from '../admin/CheckoutModal';
import { AddDeviceModal } from '../admin/AddDeviceModal';
import { ManageDevicesModal } from '../admin/ManageDevicesModal';
import { TimeUpAlarm } from '../admin/TimeUpAlarm';

export const ClashHome: React.FC = () => {
  const { devices, sessions, settings, extendSession } = useLounge();

  // Selected device for full details modal
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);

  // Sub-modals from inside session
  const [addOrderSession, setAddOrderSession] = useState<GameSession | null>(null);
  const [transferSession, setTransferSession] = useState<GameSession | null>(null);
  const [checkoutSession, setCheckoutSession] = useState<GameSession | null>(null);

  // Top header actions
  const [showAddDeviceModal, setShowAddDeviceModal] = useState(false);
  const [showManageDevicesModal, setShowManageDevicesModal] = useState(false);

  // A notification tap opens /?alarm=<sessionId>: land straight in that session's
  // close flow instead of making the staff member hunt for the device.
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('alarm');
    if (!sessionId) return;
    const target = sessions.find((s) => s.id === sessionId && s.status === 'active');
    if (target) {
      setSelectedDevice(devices.find((d) => d.id === target.deviceId) || null);
      setCheckoutSession(target);
    }
    params.delete('alarm');
    const clean = window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
    window.history.replaceState(null, '', clean);
    // Runs once per load, after the first state snapshot arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions.length]);

  // Force live ticking for on-capsule timers
  const [, setTick] = useState(0);
  React.useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-col text-[#DEDEDE]">
      
      {/* Centered Mobile/Tablet App Shell matching user's sketch */}
      <div className="w-full max-w-lg mx-auto flex flex-col space-y-4">
        <TimeUpAlarm onCheckout={(s) => setCheckoutSession(s)} onExtend={(s, m) => extendSession(s.id, m)} />
        
        {/* Top Header Bar: big bold "Clash." wordmark and the devices editor.
            Role, cloud sync, theme and lock controls live in the admin bar above. */}
        <div dir="ltr" className="flex items-center justify-between px-2 py-1">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white select-none flex items-baseline">
            <span dir="ltr" className="inline-block">Clash<span className="text-white ms-0.5">.</span></span>
          </h1>

          <button
            onClick={() => setShowManageDevicesModal(true)}
            className="p-1.5 text-white hover:text-[#FFA07A] transition-transform active:scale-90"
            title="إدارة الأجهزة (إضافة، تعديل، حذف)"
          >
            <Pencil className="w-5 h-5" />
          </button>
        </div>

        {/* Outer Curved Container from Sketch */}
        <div className="w-full border border-[#333333]/60 rounded-3xl p-4 sm:p-5 bg-[#141414]/50 backdrop-blur-md flex flex-col space-y-3 shadow-xl">
          
          {/* Stack of Device Capsules / Pills */}
          {devices.map((device) => {
            const session = sessions.find((s) => s.deviceId === device.id && s.status === 'active');
            const isBusy = device.status === 'busy' && !!session;
            const stats = session ? calculateSessionLiveStats(session, undefined, settings) : null;
            const isVip = device.type === 'VIP_ROOM';

            return (
              <div
                key={device.id}
                onClick={() => setSelectedDevice(device)}
                className={`w-full rounded-2xl border p-4 cursor-pointer transition-all duration-200 active:scale-[0.985] group ${
                  isBusy
                    ? 'bg-[#222222] border-white/80 shadow-md shadow-white/10 hover:border-white'
                    : device.status === 'maintenance'
                    ? 'bg-[#141414] border-[#2E2E2E]/60 opacity-65'
                    : 'bg-[#161616]/90 border-[#1F1F1F] hover:bg-[#1C1C1C] hover:border-[#3E3E3E]'
                }`}
              >
                {isBusy && session && stats ? (
                  /* IN USE: Two Dedicated Lines */
                  <div className="flex flex-col gap-2.5 w-full">
                    {/* Row 1: Indicator + Name + Radiant Glowing VIP Badge (no PS5/PS4, no Single/Multi) */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full bg-white shrink-0" />
                        <span className="font-bold text-sm sm:text-base text-white truncate">
                          {device.name}
                        </span>
                        {isVip && (
                          <span
                            className="text-[10px] tracking-widest px-2.5 py-0.5 rounded-full border border-white/15 text-[#A8A8A8] font-medium shrink-0"
                          >
                            VIP
                          </span>
                        )}
                      </div>

                      {session.orders.length > 0 && (
                        <span className="text-[11px] text-[#8C8C8C] flex items-center gap-1 shrink-0">
                          <Coffee className="w-3 h-3 text-white" />
                          +{session.orders.length}
                        </span>
                      )}
                    </div>

                    {/* Row 2: Timer and Bill on a dedicated line of their own! */}
                    <div className="flex items-center justify-between pt-2 border-t border-[#333333]/40 text-xs">
                      <div className="flex items-center gap-1.5 font-mono font-bold text-white">
                        <Clock className="w-3.5 h-3.5 text-white" />
                        <span>{formatMinutes(stats.exactMinutes)}</span>
                        {session.customerName && (
                          <span className="text-[11px] text-[#8C8C8C] font-normal font-sans ml-1">
                            • {session.customerName}
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-sm sm:text-base text-white">
                        {stats.grandTotal.toFixed(0)} ج.م
                      </div>
                    </div>
                  </div>
                ) : device.status === 'maintenance' ? (
                  /* MAINTENANCE */
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[#A3A3A3] shrink-0" />
                      <span className="font-medium text-sm sm:text-base text-[#777777] truncate">
                        {device.name}
                      </span>
                      {isVip && (
                        <span className="text-[10px] tracking-widest px-2.5 py-0.5 rounded-full border border-white/15 text-[#A8A8A8] font-medium shrink-0">
                          VIP
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[#8C8C8C] font-medium shrink-0">
                      صيانة
                    </span>
                  </div>
                ) : (
                  /* AVAILABLE (DIMMED, NO "Available" TAG, NO TYPE BADGE, GLOWING VIP IF VIP) */
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[#333333] shrink-0" />
                      <span className="font-medium text-sm sm:text-base text-[#8C8C8C] group-hover:text-[#DEDEDE] truncate transition-colors">
                        {device.name}
                      </span>
                      {isVip && (
                        <span
                          className="text-[10px] tracking-widest px-2.5 py-0.5 rounded-full border border-white/15 text-[#A8A8A8] font-medium shrink-0"
                        >
                          VIP
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-[#555555] group-hover:text-[#8C8C8C] font-medium transition-colors">
                        {device.hourlyRateSingle === device.hourlyRateMulti ? (
                          `${device.hourlyRateSingle} ج.م/س`
                        ) : (
                          <>
                            <span dir="ltr" className="inline-block"><span className="hidden sm:inline">فردي: </span>{device.hourlyRateSingle} <span className="text-[#444444]">•</span> <span className="hidden sm:inline">مالتي: </span>{device.hourlyRateMulti} ج.م/س</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {devices.length === 0 && (
            <div className="text-center py-20 text-xs text-[#8C8C8C] flex flex-col items-center justify-center space-y-3">
              <p>مفيش أجهزة مضافة لسه.</p>
              <button
                onClick={() => setShowAddDeviceModal(true)}
                className="px-4 py-2 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold"
              >
                + ضيف أول جهاز
              </button>
            </div>
          )}

        </div>

      </div>

      {/* MODALS */}
      {selectedDevice && (
        <DeviceDetailsModal
          device={selectedDevice}
          session={sessions.find((s) => s.deviceId === selectedDevice.id && s.status === 'active')}
          onClose={() => setSelectedDevice(null)}
          onAddOrder={(sess) => setAddOrderSession(sess)}
          onTransfer={(sess) => setTransferSession(sess)}
          onCheckout={(sess) => setCheckoutSession(sess)}
        />
      )}

      {addOrderSession && (
        <AddOrderModal
          session={sessions.find((s) => s.id === addOrderSession.id) || addOrderSession}
          onClose={() => setAddOrderSession(null)}
        />
      )}

      {transferSession && (
        <TransferSessionModal
          session={sessions.find((s) => s.id === transferSession.id) || transferSession}
          onClose={() => setTransferSession(null)}
        />
      )}

      {checkoutSession && (
        <CheckoutModal
          session={sessions.find((s) => s.id === checkoutSession.id) || checkoutSession}
          onClose={() => setCheckoutSession(null)}
        />
      )}

      {showAddDeviceModal && (
        <AddDeviceModal
          onClose={() => setShowAddDeviceModal(false)}
        />
      )}

      {showManageDevicesModal && (
        <ManageDevicesModal
          onClose={() => setShowManageDevicesModal(false)}
          onAddNew={() => {
            setShowManageDevicesModal(false);
            setShowAddDeviceModal(true);
          }}
        />
      )}

    </div>
  );
};
