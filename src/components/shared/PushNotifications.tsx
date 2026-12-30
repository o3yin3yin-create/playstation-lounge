'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellRing, Check, Share, X } from 'lucide-react';

/**
 * Turns on session notifications for this phone or browser.
 *
 * The staff member accepts once per device; from then on the server sends the
 * time-up push even when the app is closed. On iPhone Apple only allows web push
 * once the app is on the Home Screen, so that case gets instructions instead of
 * a button that would silently fail.
 */

const TOKEN_KEY = 'clash_auth_token';
const DISMISS_KEY = 'clash_push_dismissed';

type State = 'loading' | 'unsupported' | 'ios-install' | 'off' | 'on' | 'denied' | 'working' | 'error';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

function isIos() {
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const PushNotifications: React.FC = () => {
  const [state, setState] = useState<State>('loading');
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  /** Hand the browser's subscription to the server. Idempotent. */
  const saveToServer = useCallback(async (sub: PushSubscription) => {
    try {
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ subscription: sub.toJSON(), label: navigator.userAgent.slice(0, 80) }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, []);

  const register = useCallback(async () => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setState('unsupported');
      return;
    }
    if (isIos() && !isStandalone()) {
      setState('ios-install');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing && Notification.permission === 'granted') {
        // The browser can hold a subscription the server has never seen (a row
        // that was pruned, a phone set up before this device, a new endpoint
        // after an iOS update). Saying "enabled" without saving it is what made
        // the test button fail with nothing in the log, so the device is handed
        // to the server again every time the app opens.
        const saved = await saveToServer(existing);
        if (saved) {
          setEndpoint(existing.endpoint);
          setState('on');
        } else {
          setState('off');
          setNote('الجهاز مش مسجل على السيرفر. دوس «فعّل الإشعارات» تاني.');
        }
        return;
      }
      setState(Notification.permission === 'denied' ? 'denied' : 'off');
    } catch {
      setState('error');
    }
  }, [saveToServer]);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') setDismissed(true);
    } catch {
      /* private mode */
    }
    void register();
  }, [register]);

  const enable = useCallback(async () => {
    setState('working');
    setNote(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const keyRes = await fetch('/api/push/key', { cache: 'no-store' });
      const keyJson = await keyRes.json();
      if (!keyJson?.publicKey) {
        setState('error');
        setNote('مفتاح الإشعارات مش متظبط على السيرفر.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
        }));

      if (!(await saveToServer(sub))) {
        setState('error');
        setNote('السيرفر رفض التسجيل. سجّل دخول تاني وجرب.');
        return;
      }
      setEndpoint(sub.endpoint);
      setState('on');
    } catch {
      setState('error');
      setNote('مش عارف أفعّل الإشعارات على الجهاز ده.');
    }
  }, [saveToServer]);

  const postTest = useCallback(async (target: string) => {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ endpoint: target }),
    });
    const json = await res.json().catch(() => null);
    return { res, json };
  }, []);

  const sendTest = useCallback(async () => {
    if (!endpoint) return;
    setNote('بنبعت إشعار تجريبي…');
    try {
      const { res, json } = await postTest(endpoint);
      if (json?.ok) {
        setNote('الإشعار التجريبي اتبعت — استنى ثانية.');
        return;
      }
      if (json?.reason === 'vapid-missing') {
        setNote('مفتاح الإشعارات مش متظبط على السيرفر.');
        return;
      }
      if (json?.reason === 'not-subscribed' || json?.reason === 'expired') {
        // The server has no live row for this device. Register it again and
        // send once more, so the button fixes itself instead of asking the
        // cashier to toggle notifications off and on.
        setNote('الجهاز مش مسجل على السيرفر — بنسجله ونبعت تاني…');
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub && (await saveToServer(sub))) {
          setEndpoint(sub.endpoint);
          const retry = await postTest(sub.endpoint);
          setNote(retry.json?.ok ? 'الإشعار التجريبي اتبعت — استنى ثانية.' : 'لسه فشل. قوللي وهبص في سجل الإشعارات.');
        } else {
          setNote('مش عارف أسجل الجهاز. سجّل دخول تاني وجرب.');
        }
        return;
      }
      if (!res.ok) {
        setNote(res.status === 401 ? 'سجّل دخول تاني وجرب.' : 'الإرسال فشل.');
        return;
      }
      setNote('الإرسال فشل.');
    } catch {
      setNote('الإرسال فشل.');
    }
  }, [endpoint, postTest, saveToServer]);

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* private mode */
    }
    setDismissed(true);
  };

  if (state === 'loading' || state === 'unsupported') return null;
  if (state === 'on' && !note) {
    return (
      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#141414] px-3 py-2 text-[11px] text-[#8C8C8C]">
        <span className="flex items-center gap-1.5 text-[#DEDEDE]">
          <BellRing className="w-3.5 h-3.5" />
          إشعارات الجلسات مفعّلة على الجهاز ده
        </span>
        <button onClick={sendTest} className="rounded-full border border-[#333333] px-2.5 py-1 text-[11px] text-[#DEDEDE]">
          جرّب إشعار
        </button>
      </div>
    );
  }

  if (state === 'on' && note) {
    return (
      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#141414] px-3 py-2 text-[11px]">
        <span className="text-[#DEDEDE]">{note}</span>
        <button onClick={() => setNote(null)} className="text-[#8C8C8C]">تم</button>
      </div>
    );
  }

  if (dismissed) return null;

  if (state === 'ios-install') {
    return (
      <div className="mb-3 rounded-2xl border border-white/10 bg-[#141414] p-3 text-xs text-[#DEDEDE]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold">
            <Bell className="w-4 h-4" />
            إشعارات الجلسات على الآيفون
          </div>
          <button onClick={dismiss} aria-label="إغلاق" className="text-[#8C8C8C]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-2 leading-6 text-[11px] text-[#B4B4B4]">
          آبل مش بتسمح بالإشعارات من المتصفح على الآيفون. لازم تضيف التطبيق للشاشة الرئيسية الأول:
        </p>
        <ol className="mt-1 list-decimal space-y-1 pr-4 text-[11px] text-[#B4B4B4]">
          <li className="flex items-center gap-1">
            اضغط زرار المشاركة <Share className="w-3 h-3" /> تحت في سفاري.
          </li>
          <li>اختار «إضافة إلى الشاشة الرئيسية».</li>
          <li>افتح Clash من الأيقونة اللي ظهرت، وبعدها فعّل الإشعارات من هنا.</li>
        </ol>
      </div>
    );
  }

  const blocked = state === 'denied';

  return (
    <div className="mb-3 rounded-2xl border border-white/10 bg-[#141414] p-3 text-xs text-[#DEDEDE]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold">
          <Bell className="w-4 h-4" />
          {blocked ? 'الإشعارات مقفولة من إعدادات المتصفح' : 'فعّل إشعارات انتهاء الوقت'}
        </div>
        <button onClick={dismiss} aria-label="إغلاق" className="text-[#8C8C8C]">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="mt-1.5 text-[11px] leading-6 text-[#B4B4B4]">
        {blocked
          ? 'افتح إعدادات الموقع في المتصفح واسمح بالإشعارات، وبعدها ارجع هنا.'
          : 'لما وقت جهاز يخلص، هيوصلك إشعار على الموبايل حتى لو التطبيق مقفول. مرة واحدة بس على كل جهاز.'}
      </p>
      {note && <p className="mt-1 text-[11px] text-[#F0B429]">{note}</p>}
      <div className="mt-2 flex items-center gap-2">
        {!blocked && (
          <button
            onClick={enable}
            disabled={state === 'working'}
            className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-black disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            {state === 'working' ? 'بنفعّل…' : 'فعّل الإشعارات'}
          </button>
        )}
        <button onClick={dismiss} className="rounded-full border border-[#333333] px-3 py-1.5 text-[11px] text-[#8C8C8C]">
          مش دلوقتي
        </button>
      </div>
    </div>
  );
};
