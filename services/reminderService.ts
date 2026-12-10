import { DailyLog, Habit, HabitStatus } from '../types';

// Reminders are scheduled in the page, so they fire while the app is open or in a
// background tab. Alerts when the app is fully closed would need a push server.

export type ReminderHandler = (habit: Habit) => void;

let timers: number[] = [];

export const notificationsSupported = (): boolean =>
  typeof window !== 'undefined' && 'Notification' in window;

export const getNotificationPermission = (): NotificationPermission | 'unsupported' =>
  notificationsSupported() ? Notification.permission : 'unsupported';

export const requestNotificationPermission = async (): Promise<NotificationPermission | 'unsupported'> => {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
};

export const registerServiceWorker = () => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(err => console.warn('Service worker registration failed:', err));
};

// Shows a system notification. Returns false when that isn't possible, so the caller can
// fall back to an in-app banner.
export const showSystemNotification = async (title: string, body: string, tag?: string): Promise<boolean> => {
  if (!notificationsSupported() || Notification.permission !== 'granted') return false;
  const options: NotificationOptions = { body, tag, icon: '/icon.svg', badge: '/icon.svg' };
  try {
    // Android Chrome only allows notifications through a service worker.
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch (err) {
    console.warn('Notification failed:', err);
    return false;
  }
};

export const clearReminders = () => {
  timers.forEach(t => window.clearTimeout(t));
  timers = [];
};

const timeToday = (hhmm: string): Date | null => {
  const [h, m] = hhmm.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};

// Schedules one reminder for each habit due later today that isn't done or skipped yet.
export const scheduleReminders = (habits: Habit[], todayLogs: DailyLog[], onDue: ReminderHandler): number => {
  clearReminders();
  const now = Date.now();
  const today = new Date().getDay();
  const handled = new Set(
    todayLogs.filter(l => l.status === HabitStatus.COMPLETED || l.status === HabitStatus.SKIPPED).map(l => l.habitId)
  );

  habits.forEach(habit => {
    if (habit.enabled === false) return;
    if (habit.frequency && habit.frequency.length > 0 && !habit.frequency.includes(today)) return;
    if (handled.has(habit.id)) return;
    const at = timeToday(habit.time);
    if (!at) return;
    const delay = at.getTime() - now;
    if (delay <= 0) return;
    timers.push(window.setTimeout(() => onDue(habit), delay));
  });
  return timers.length;
};

// Milliseconds until the next local midnight (plus a second of slack).
export const msUntilMidnight = (): number => {
  const next = new Date();
  next.setHours(24, 0, 1, 0);
  return next.getTime() - Date.now();
};
