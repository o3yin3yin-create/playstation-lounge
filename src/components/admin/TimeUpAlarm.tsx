'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlarmClock, BellRing, TimerReset, Receipt, Volume2, VolumeX } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { calculateSessionLiveStats, formatArabicTime } from '../../lib/calculations';
import { GameSession } from '../../types';

/**
 * Time-up alarm for fixed sessions.
 *
 * Rules (from the lounge owner):
 * - A fixed session that reaches its planned end starts a loud, repeating alarm.
 * - Nothing closes on its own: the server and the timer never end a session. The
 *   staff member either closes the bill or extends by 15 minutes.
 * - After 5 minutes with no action the alarm re-fires every 60 seconds and the
 *   card is marked "متأخر" (heavier weight, same palette).
 * - Overtime is charged per minute at the rate locked on the session, through the
 *   same calculation function the bill uses.
 */
const ESCALATE_AFTER_MINUTES = 5;
const REPEAT_EVERY_MS = 60_000;
const AUDIO_PREF_KEY = 'clash_alarm_audio_on';

export const TimeUpAlarm: React.FC<{
  onCheckout: (session: GameSession) => void;
  onExtend: (session: GameSession, minutes: number) => void;
}> = ({ onCheckout, onExtend }) => {
  const { sessions, devices, settings } = useLounge();
  const [now, setNow] = useState(() => new Date());
  const [audioOn, setAudioOn] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [burstTick, setBurstTick] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  // Tick so the alarm appears the second a session runs out.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // The staff member turns the sound on once; browsers (and iOS in particular)
  // only allow audio to start from a user gesture.
  useEffect(() => {
    try {
      if (localStorage.getItem(AUDIO_PREF_KEY) === '1') setAudioOn(true);
    } catch {
      /* private mode */
    }
  }, []);

  const alarms = sessions
    .filter((s) => s.status === 'active' && s.sessionType === 'fixed' && !!s.plannedMinutes)
    .map((s) => {
      const stats = calculateSessionLiveStats(s, now, settings);
      const endTime = new Date(new Date(s.startTime).getTime() + (s.plannedMinutes || 0) * 60_000);
      const overtimeMinutes = stats.isOvertime ? Math.floor((stats.elapsedMinutes || 0) - (s.plannedMinutes || 0)) : 0;
      const device = devices.find((d) => d.id === s.deviceId);
      return { session: s, stats, endTime, overtimeMinutes, deviceName: device?.name || 'جهاز' };
    })
    .filter((a) => a.stats.isOvertime)
    .sort((a, b) => b.overtimeMinutes - a.overtimeMinutes);

  const hasAlarm = alarms.length > 0;
  const escalated = alarms.some((a) => a.overtimeMinutes >= ESCALATE_AFTER_MINUTES);

  const startAudio = useCallback(async () => {
    const el = audioRef.current;
    if (!el) return;
    try {
      el.currentTime = 0;
      await el.play();
      setAudioReady(true);
    } catch {
      setAudioReady(false);
    }
  }, []);

  const stopAudio = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
  }, []);

  // Continuous loop while the alarm is fresh.
  useEffect(() => {
    if (!hasAlarm || !audioOn || escalated) {
      if (!hasAlarm || !audioOn) stopAudio();
      return;
    }
    void startAudio();
    const el = audioRef.current;
    if (el) el.loop = true;
  }, [hasAlarm, audioOn, escalated, startAudio, stopAudio]);

  // Escalated: a full burst every 60 seconds instead of a constant drone.
  useEffect(() => {
    if (!hasAlarm || !audioOn || !escalated) return;
    const el = audioRef.current;
    if (el) el.loop = false;
    void startAudio();
    const timer = setInterval(() => {
      setBurstTick((t) => t + 1);
      void startAudio();
    }, REPEAT_EVERY_MS);
    return () => clearInterval(timer);
  }, [hasAlarm, audioOn, escalated, startAudio]);

  // Keep the screen awake while an alarm is ringing.
  useEffect(() => {
    if (!hasAlarm || typeof navigator === 'undefined') return;
    const anyNav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    let cancelled = false;
    const acquire = async () => {
      try {
        if (!anyNav.wakeLock || document.visibilityState !== 'visible') return;
        const lock = await anyNav.wakeLock.request('screen');
        if (cancelled) {
          void lock.release();
          return;
        }
        wakeLockRef.current = lock;
      } catch {
        /* not supported, or refused */
      }
    };
    void acquire();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      const lock = wakeLockRef.current;
      wakeLockRef.current = null;
      if (lock) void lock.release();
    };
  }, [hasAlarm]);

  const enableAudio = () => {
    setAudioOn(true);
    try {
      localStorage.setItem(AUDIO_PREF_KEY, '1');
    } catch {
      /* private mode */
    }
    void startAudio();
  };

  const disableAudio = () => {
    setAudioOn(false);
    try {
      localStorage.setItem(AUDIO_PREF_KEY, '0');
    } catch {
      /* private mode */
    }
    stopAudio();
  };

  return (
    <>
      <audio ref={audioRef} src="/alarm.mp3" preload="auto" playsInline />

      {!hasAlarm && !audioOn && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={enableAudio}
            className="text-[11px] font-semibold text-[#8C8C8C] hover:text-white flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#333333] bg-[#141414]"
          >
            <Volume2 className="w-3.5 h-3.5" />
            شغّل صوت الإنذار
          </button>
        </div>
      )}

      {hasAlarm && (
        <div className="space-y-2">
          {alarms.map(({ session, endTime, overtimeMinutes, deviceName }) => {
            const late = overtimeMinutes >= ESCALATE_AFTER_MINUTES;
            return (
              <div
                key={session.id}
                className={`rounded-3xl border-2 p-4 space-y-3 ${
                  late
                    ? 'border-white bg-[#1C1C1C] shadow-[0_0_0_1px_rgba(255,255,255,0.35)]'
                    : 'border-white/60 bg-[#161616]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`rounded-2xl p-2 ${late ? 'bg-white text-black' : 'bg-[#2A2A2A] text-white'}`}>
                      <BellRing className={`w-4 h-4 ${late ? '' : 'animate-pulse'}`} />
                    </span>
                    <div className="min-w-0">
                      <div className={`text-sm truncate ${late ? 'font-black text-white' : 'font-bold text-white'}`}>
                        {deviceName} — الوقت خلص
                      </div>
                      <div className="text-[11px] text-[#A8A8A8] mt-0.5 flex items-center gap-1.5">
                        <AlarmClock className="w-3 h-3" />
                        انتهى {formatArabicTime(endTime)}
                        {overtimeMinutes > 0 && (
                          <span className={late ? 'font-black text-white' : 'font-semibold text-[#D4D4D4]'}>
                            · متأخر {overtimeMinutes} د
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={audioOn ? disableAudio : enableAudio}
                    title={audioOn ? 'إيقاف الصوت' : 'تشغيل الصوت'}
                    className="p-2 rounded-xl text-[#DEDEDE] hover:text-white hover:bg-[#1F1F1F] transition-colors shrink-0"
                  >
                    {audioOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onCheckout(session)}
                    className="py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-black/30 transition-colors"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    اقفل وحاسب
                  </button>
                  <button
                    type="button"
                    onClick={() => onExtend(session, 15)}
                    className="py-2.5 rounded-full border border-white/40 bg-white/5 text-white hover:bg-white/10 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <TimerReset className="w-3.5 h-3.5" />
                    مدّ ١٥ دقيقة
                  </button>
                </div>

                {!audioOn && (
                  <button
                    type="button"
                    onClick={enableAudio}
                    className="w-full text-[11px] font-semibold text-[#DEDEDE] bg-[#242424] hover:bg-[#2C2C2C] rounded-xl py-2 flex items-center justify-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    شغّل الصوت (اضغط مرة واحدة)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
