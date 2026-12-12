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

export const safeTz = (tz: string) => {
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

// ---- Daily summary ----
export interface Digest { morning: boolean; morningAt: string; evening: boolean; eveningAt: string }
export const DEFAULT_DIGEST: Digest = { morning: true, morningAt: '08:00', evening: true, eveningAt: '20:00' };

const fmt12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
const list = (names: string[], max = 3) => names.slice(0, max).join(', ') + (names.length > max ? ` +${names.length - max} more` : '');

// The text of the morning plan or the evening nudge for one day, or null when there is nothing to say.
export const digestMessage = (kind: 'morning' | 'evening', habits: Habit[], logs: Log[], todos: Todo[], date: string, weekday: number): { title: string; body: string } | null => {
  const open = todos.filter(t => !t.done && !t.deleted && t.dueDate);
  const dueToday = open.filter(t => t.dueDate === date).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const overdue = open.filter(t => t.dueDate! < date);
  if (kind === 'morning') {
    const todayHabits = habits.filter(h => h.enabled !== false && (!h.frequency || !h.frequency.length || h.frequency.includes(weekday)));
    if (!dueToday.length && !overdue.length && !todayHabits.length) return null;
    const parts: string[] = [];
    if (dueToday.length) parts.push(`${dueToday.length} task${dueToday.length > 1 ? 's' : ''}`);
    if (todayHabits.length) parts.push(`${todayHabits.length} habit${todayHabits.length > 1 ? 's' : ''}`);
    const first = dueToday.find(t => t.time);
    const lines = [
      parts.length ? `Today: ${parts.join(' and ')}.` : '',
      first ? `First: ${first.title} at ${fmt12(first.time!)}.` : dueToday.length ? `${list(dueToday.map(t => t.title))}.` : '',
      overdue.length ? `${overdue.length} overdue: ${list(overdue.map(t => t.title), 2)}.` : '',
    ].filter(Boolean);
    return { title: 'Good morning! Your plan for today', body: lines.join(' ') };
  }
  const left = [...overdue, ...dueToday];
  if (!left.length) return null;
  return {
    title: `${left.length} task${left.length > 1 ? 's' : ''} still open today`,
    body: `${list(left.map(t => t.title))}. Finish one now, or move it to tomorrow.`,
  };
};

// Summary notifications whose minute falls in (from, to].
export const dueDigests = (digest: Partial<Digest> | null | undefined, habits: Habit[], logs: Log[], todos: Todo[], tzIn: string, from: number, to: number): Reminder[] => {
  const d = { ...DEFAULT_DIGEST, ...(digest || {}) };
  if (!d.morning && !d.evening) return [];
  const tz = safeTz(tzIn);
  const out: Reminder[] = [];
  for (let m = Math.floor(from / 60000) + 1; m <= Math.floor(to / 60000); m++) {
    const { date, time, weekday } = localParts(m * 60000, tz);
    for (const kind of ['morning', 'evening'] as const) {
      if (!d[kind] || d[`${kind}At` as 'morningAt' | 'eveningAt'] !== time) continue;
      const msg = digestMessage(kind, habits, logs, todos, date, weekday);
      if (msg) out.push({ habitId: `digest:${kind}`, date, title: msg.title, body: msg.body, tag: `digest-${kind}` });
    }
  }
  return out;
};
