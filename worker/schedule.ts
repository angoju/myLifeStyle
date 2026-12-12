// Works out which reminders are due for one device between two moments.
// Times are wall-clock "HH:MM" in the device's own time zone, so this is DST-safe.

export interface Habit { id: string; title: string; description?: string; time: string; frequency?: number[]; enabled?: boolean }
export interface Log { habitId: string; date: string; status: string }
export interface Todo { id: string; title: string; notes?: string; list?: string; dueDate?: string; time?: string; remind?: boolean; done?: boolean; deleted?: boolean }
export interface Reminder { habitId: string; title: string; body: string; tag: string; date: string }

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export const localParts = (at: number, tz: string) => {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(at)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, weekday: WEEKDAYS[p.weekday] };
};

const safeTz = (tz: string) => {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return 'Asia/Kolkata'; }
};

// Reminders whose minute falls in (from, to]. Habits already done or skipped that day are left out.
export const dueReminders = (habits: Habit[], logs: Log[], tzIn: string, from: number, to: number): Reminder[] => {
  const tz = safeTz(tzIn);
  const handled = new Set(logs.filter(l => l.status === 'COMPLETED' || l.status === 'SKIPPED').map(l => `${l.habitId}|${l.date}`));
  const out: Reminder[] = [];
  const firstMinute = Math.floor(from / 60000) + 1;
  const lastMinute = Math.floor(to / 60000);
  for (let m = firstMinute; m <= lastMinute; m++) {
    const { date, time, weekday } = localParts(m * 60000, tz);
    for (const h of habits) {
      if (h.enabled === false || !h.time || h.time.slice(0, 5) !== time) continue;
      if (h.frequency && h.frequency.length > 0 && !h.frequency.includes(weekday)) continue;
      if (handled.has(`${h.id}|${date}`)) continue;
      out.push({
        habitId: h.id,
        date,
        title: `Time for ${h.title}`,
        body: h.description ? `${time} · ${h.description}` : `Scheduled at ${time}`,
        tag: `habit-${h.id}`,
      });
    }
  }
  return out;
};

// To-dos with a reminder whose date and minute fall in (from, to], in the device's time zone.
export const dueTodoReminders = (todos: Todo[], tzIn: string, from: number, to: number): Reminder[] => {
  const tz = safeTz(tzIn);
  const out: Reminder[] = [];
  const firstMinute = Math.floor(from / 60000) + 1;
  const lastMinute = Math.floor(to / 60000);
  for (let m = firstMinute; m <= lastMinute; m++) {
    const { date, time } = localParts(m * 60000, tz);
    for (const t of todos) {
      if (!t.remind || t.done || t.deleted || !t.time || t.dueDate !== date || t.time.slice(0, 5) !== time) continue;
      out.push({
        habitId: `todo:${t.id}`,
        date,
        title: `To-do: ${t.title}`,
        body: [time, t.list, t.notes].filter(Boolean).join(' · '),
        tag: `todo-${t.id}`,
      });
    }
  }
  return out;
};
