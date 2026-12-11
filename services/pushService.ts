import { supabase } from './supabaseClient';

// Phone notifications through Web Push: the server sends each reminder at its time,
// so it arrives even when the app is closed. On iPhone this needs iOS 16.4+ and the
// app opened from the Home Screen.

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
const FLAG = 'lc_push_on';

export type PushState = 'on' | 'off' | 'denied' | 'needs-install' | 'unsupported';

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export const pushSupported = () =>
  Boolean(VAPID_PUBLIC_KEY) && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// True when this device gets reminders from the server, so the app shouldn't show its own copy.
export const pushActiveHere = () => { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } };
const setFlag = (on: boolean) => { try { on ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG); } catch {} };

const keyBytes = (b64url: string) => {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
};

const registration = async () => {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
};

const currentSubscription = async () => {
  if (!pushSupported()) return null;
  const reg = await registration();
  return reg.pushManager.getSubscription();
};

const save = async (sub: PushSubscription) => {
  if (!supabase) throw new Error('Cloud is not configured.');
  const json = sub.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
  });
  if (error) throw new Error(error.message);
};

export const getPushState = async (): Promise<PushState> => {
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const sub = await currentSubscription().catch(() => null);
  setFlag(Boolean(sub));
  return sub ? 'on' : 'off';
};

export const enablePush = async (): Promise<PushState> => {
  if (!pushSupported()) return getPushState();
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY!) });
  await save(sub);
  setFlag(true);
  return 'on';
};

export const disablePush = async (): Promise<PushState> => {
  const sub = await currentSubscription().catch(() => null);
  if (sub) {
    if (supabase) await supabase.rpc('remove_push_subscription', { p_endpoint: sub.endpoint });
    await sub.unsubscribe().catch(() => {});
  }
  setFlag(false);
  return getPushState();
};

// After sign-in: make sure this device's subscription belongs to the signed-in account.
export const refreshPushOwner = async () => {
  const sub = await currentSubscription().catch(() => null);
  setFlag(Boolean(sub));
  if (sub) await save(sub).catch(err => console.warn('Could not save push subscription:', err));
};

// Before sign-out: stop sending this account's reminders to this device.
export const forgetPushOnSignOut = async () => {
  const sub = await currentSubscription().catch(() => null);
  if (sub && supabase) await supabase.rpc('remove_push_subscription', { p_endpoint: sub.endpoint }).then(() => {}, () => {});
  if (sub) await sub.unsubscribe().catch(() => {});
  setFlag(false);
};

export const sendTestPush = async () => {
  const sub = await currentSubscription();
  if (!sub || !supabase) throw new Error('Turn on phone notifications first.');
  const { data } = await supabase.auth.getSession();
  const res = await fetch('/api/push/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: JSON.stringify(sub.toJSON()),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error || `Test failed (${res.status})`);
};
