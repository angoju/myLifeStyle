import { Todo, TodoPriority, TodoRepeat } from '../types';
import { toLocalDateString } from './storageService';
import { digestMessage, DEFAULT_DIGEST } from '../worker/schedule';
import type { Habit, DigestSettings } from '../types';

// Dates here are local "YYYY-MM-DD" strings, so they never shift with the time zone.
export const parseDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parseDate(s); d.setDate(d.getDate() + n); return toLocalDateString(d); };
export const todayStr = () => toLocalDateString(new Date());

const addMonths = (s: string, n: number) => {
  const d = parseDate(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toLocalDateString(d);
};

// The next date after `from` for a repeating to-do.
export const nextOccurrence = (from: string, repeat: TodoRepeat): string => {
  switch (repeat) {
    case 'daily': return addDays(from, 1);
    case 'weekdays': {
      let d = addDays(from, 1);
      while ([0, 6].includes(parseDate(d).getDay())) d = addDays(d, 1);
      return d;
    }
    case 'weekly': return addDays(from, 7);
    case 'monthly': return addMonths(from, 1);
    case 'yearly': return addMonths(from, 12);
    default: return from;
  }
};

// Ticking a repeating to-do moves it to its next date (from today at the earliest) instead of closing it.
export const completeTodo = (t: Todo): Todo => {
  if (t.repeat && t.repeat !== 'none' && t.dueDate) {
    const today = todayStr();
    let next = nextOccurrence(t.dueDate, t.repeat);
    while (next < today) next = nextOccurrence(next, t.repeat);
    return { ...t, dueDate: next, done: false, doneAt: Date.now(), history: [...(t.history || []), today].slice(-366), subtasks: t.subtasks?.map(s => ({ ...s, done: false })) };
  }
  return { ...t, done: true, doneAt: Date.now() };
};

export const isRepeating = (t: Todo) => !!t.repeat && t.repeat !== 'none';
export const isOverdue = (t: Todo, today = todayStr()) => {
  if (t.done || !t.dueDate) return false;
  if (t.dueDate < today) return true;
  if (t.dueDate === today && t.time) {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return t.time < hhmm;
  }
  return false;
};

const PRIORITY_RANK: Record<TodoPriority, number> = { high: 0, medium: 1, low: 2, none: 3 };
// Earliest date first, then time, then priority, then starred, then newest.
export const compareTodos = (a: Todo, b: Todo) =>
  (a.dueDate || '9999').localeCompare(b.dueDate || '9999')
  || (a.time || '99').localeCompare(b.time || '99')
  || PRIORITY_RANK[a.priority || 'none'] - PRIORITY_RANK[b.priority || 'none']
  || Number(!!b.starred) - Number(!!a.starred)
  || b.createdAt - a.createdAt;

export const REPEAT_LABEL: Record<TodoRepeat, string> = {
  none: 'Does not repeat', daily: 'Every day', weekdays: 'Weekdays', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year',
};

export const PRIORITY_STYLE: Record<Exclude<TodoPriority, 'none'>, { label: string; dot: string; text: string; ring: string }> = {
  high: { label: 'High', dot: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400', ring: 'border-rose-400' },
  medium: { label: 'Medium', dot: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', ring: 'border-amber-400' },
  low: { label: 'Low', dot: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-400', ring: 'border-sky-400' },
};

// "Today", "Tomorrow", "Mon 14 Dec", with the year only when it differs.
export const friendlyDate = (s: string, today = todayStr()) => {
  if (s === today) return 'Today';
  if (s === addDays(today, 1)) return 'Tomorrow';
  if (s === addDays(today, -1)) return 'Yesterday';
  const d = parseDate(s);
  const sameYear = d.getFullYear() === parseDate(today).getFullYear();
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
};

export const friendlyTime = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`;
};

// ---- Smart quick add ----
// Reads a date, time, repeat, priority and list out of a typed line, e.g.
// "Pay rent every month 5th 10am !high #Home" or "call amma tomorrow 6pm".
export interface ParsedTodo { title: string; dueDate?: string; time?: string; repeat?: TodoRepeat; priority?: TodoPriority; list?: string; starred?: boolean; }

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Whole words only, so "wedding" or "monitor" are never read as a day.
const DAY_RE = '(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thu|friday|fri|saturday|sat)';
const MONTH_RE = '(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)';

export const parseQuickAdd = (input: string, lists: string[]): ParsedTodo => {
  let text = ` ${input.trim()} `;
  const out: ParsedTodo = { title: '' };
  const today = todayStr();
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = text.match(re);
    if (m && fn(m) !== false) text = text.replace(m[0], ' ');
  };

  // #List (matches an existing list, case-insensitive; a new name is kept as typed)
  take(/\s#([\p{L}\p{N}_-]+)/u, m => {
    const name = lists.find(l => l.toLowerCase().replace(/\s+/g, '') === m[1].toLowerCase()) || m[1];
    out.list = name;
  });
  // !high / !medium / !low / !!! / !1
  take(/\s(!high|!h|!!!|!1|!medium|!med|!m|!!|!2|!low|!l|!3)(?=\s)/i, m => {
    const v = m[1].toLowerCase();
    out.priority = ['!high', '!h', '!!!', '!1'].includes(v) ? 'high' : ['!medium', '!med', '!m', '!!', '!2'].includes(v) ? 'medium' : 'low';
  });
  // *  -> starred
  take(/\s\*(?=\s)/, () => { out.starred = true; });
  // repeat
  take(/\s(every\s?day|daily)(?=\s)/i, () => { out.repeat = 'daily'; });
  take(/\s(every\s?weekday|weekdays)(?=\s)/i, () => { out.repeat = 'weekdays'; });
  take(/\s(every\s?week|weekly)(?=\s)/i, () => { out.repeat = 'weekly'; });
  take(/\s(every\s?month|monthly)(?=\s)/i, () => { out.repeat = 'monthly'; });
  take(/\s(every\s?year|yearly|annually)(?=\s)/i, () => { out.repeat = 'yearly'; });
  take(new RegExp(`\\severy\\s${DAY_RE}(?=\\s)`, 'i'), m => {
    out.repeat = 'weekly';
    const idx = WEEKDAYS.findIndex(w => w.startsWith(m[1].toLowerCase()));
    let d = addDays(today, 1);
    while (parseDate(d).getDay() !== idx) d = addDays(d, 1);
    out.dueDate = d;
  });
  // time: 6pm, 6:30 pm, 18:30, at 7
  take(/\s(?:at\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i, m => {
    let h = Number(m[1]) % 12; if (m[3].toLowerCase() === 'pm') h += 12;
    const min = Number(m[2] || 0);
    if (h > 23 || min > 59) return false;
    out.time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  });
  if (!out.time) take(/\s(?:at\s)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/, m => { out.time = `${m[1].padStart(2, '0')}:${m[2]}`; });
  // "this evening", "in the morning", "tonight" (a plain "evening walk" keeps its title)
  if (!out.time) take(/\s(?:this|in the)\s(morning|afternoon|evening)(?=\s)|\s(tonight)(?=\s)/i, m => {
    const w = (m[1] || m[2]).toLowerCase();
    out.time = ({ morning: '09:00', afternoon: '15:00', evening: '18:00', tonight: '20:00' } as Record<string, string>)[w];
  });
  // date
  if (!out.dueDate) take(/\s(today|tod)(?=\s)/i, () => { out.dueDate = today; });
  if (!out.dueDate) take(/\s(tomorrow|tmrw|tmr)(?=\s)/i, () => { out.dueDate = addDays(today, 1); });
  if (!out.dueDate) take(/\s(day after tomorrow)(?=\s)/i, () => { out.dueDate = addDays(today, 2); });
  if (!out.dueDate) take(/\snext\sweek(?=\s)/i, () => { out.dueDate = addDays(today, 7); });
  if (!out.dueDate) take(/\sin\s(\d{1,3})\s(day|days|week|weeks)(?=\s)/i, m => { out.dueDate = addDays(today, Number(m[1]) * (m[2].startsWith('week') ? 7 : 1)); });
  if (!out.dueDate) take(new RegExp(`\\s(?:on\\s|next\\s)?${DAY_RE}(?=\\s)`, 'i'), m => {
    const idx = WEEKDAYS.findIndex(w => w.startsWith(m[1].toLowerCase()));
    if (idx < 0) return false;
    let d = addDays(today, 1);
    while (parseDate(d).getDay() !== idx) d = addDays(d, 1);
    out.dueDate = d;
  });
  // 25 dec, dec 25, 25/12, 25-12-2027
  if (!out.dueDate) take(new RegExp(`\\s(?:on\\s)?(\\d{1,2})(?:st|nd|rd|th)?\\s${MONTH_RE}(?=\\s)`, 'i'), m => setDayMonth(Number(m[1]), MONTHS.indexOf(m[2].toLowerCase().slice(0, 3))));
  if (!out.dueDate) take(new RegExp(`\\s(?:on\\s)?${MONTH_RE}\\s(\\d{1,2})(?:st|nd|rd|th)?(?=\\s)`, 'i'), m => setDayMonth(Number(m[2]), MONTHS.indexOf(m[1].toLowerCase().slice(0, 3))));
  if (!out.dueDate) take(/\s(?:on\s)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?(?=\s)/, m => setDayMonth(Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : undefined));
  if (!out.dueDate && out.repeat === 'monthly') take(/\s(?:on\s)?(?:the\s)?(\d{1,2})(?:st|nd|rd|th)(?=\s)/i, m => {
    const t = parseDate(today);
    const day = Number(m[1]);
    if (day < 1 || day > 31) return false;
    let d = new Date(t.getFullYear(), t.getMonth(), day);
    if (toLocalDateString(d) < today) d = new Date(t.getFullYear(), t.getMonth() + 1, day);
    out.dueDate = toLocalDateString(d);
  });

  function setDayMonth(day: number, month: number, year?: number) {
    if (month < 0 || month > 11 || day < 1 || day > 31) return false;
    const t = parseDate(today);
    let d = new Date(year ?? t.getFullYear(), month, day);
    if (d.getMonth() !== month) return false;
    if (!year && toLocalDateString(d) < today) d = new Date(t.getFullYear() + 1, month, day);
    out.dueDate = toLocalDateString(d);
  }

  if (out.repeat && !out.dueDate) out.dueDate = today;
  if (out.repeat === 'weekdays' && out.dueDate) while ([0, 6].includes(parseDate(out.dueDate).getDay())) out.dueDate = addDays(out.dueDate, 1);
  if (out.time && !out.dueDate) out.dueDate = out.time < nowHHMM() ? addDays(today, 1) : today;
  out.title = text.replace(/\s+/g, ' ').trim();
  if (!out.title) out.title = input.trim();
  return out;
};

const nowHHMM = () => { const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; };

// ---- Reminders while the app is open (phone push covers it when the app is closed) ----
let todoTimers: number[] = [];
export const clearTodoReminders = () => { todoTimers.forEach(t => window.clearTimeout(t)); todoTimers = []; };

export const scheduleTodoReminders = (todos: Todo[], onDue: (t: Todo) => void) => {
  clearTodoReminders();
  const now = Date.now();
  const today = todayStr();
  todos.forEach(t => {
    if (t.done || t.deleted || !t.remind || !t.time || t.dueDate !== today) return;
    const [h, m] = t.time.split(':').map(Number);
    const at = new Date(); at.setHours(h, m, 0, 0);
    const delay = at.getTime() - now;
    if (delay > 0 && delay < 24 * 3600 * 1000) todoTimers.push(window.setTimeout(() => onDue(t), delay));
  });
};

// Every day a task was ticked off (one-off tasks by doneAt, repeating ones by their history).
export const completionDates = (todos: Todo[]): string[] => {
  const out: string[] = [];
  todos.forEach(t => {
    if (t.history?.length) out.push(...t.history);
    if (t.done && t.doneAt) out.push(toLocalDateString(new Date(t.doneAt)));
  });
  return out;
};

// Where a task falls between two dates: its due date, plus later repeats (for the calendar).
export const occurrencesBetween = (t: Todo, from: string, to: string): string[] => {
  if (!t.dueDate || t.deleted) return [];
  const out: string[] = [];
  let d = t.dueDate;
  if (!isRepeating(t) || t.done) return d >= from && d <= to ? [d] : [];
  let guard = 0;
  while (d <= to && guard++ < 800) {
    if (d >= from) out.push(d);
    d = nextOccurrence(d, t.repeat!);
  }
  return out;
};

// Morning plan and evening nudge while the app is open (phone push sends them when it is closed).
let digestTimers: number[] = [];
export const clearDigest = () => { digestTimers.forEach(t => window.clearTimeout(t)); digestTimers = []; };
export const scheduleDigest = (settings: Partial<DigestSettings> | undefined, habits: Habit[], todos: Todo[], onDue: (title: string, body: string, kind: string) => void) => {
  clearDigest();
  const d = { ...DEFAULT_DIGEST, ...(settings || {}) };
  (['morning', 'evening'] as const).forEach(kind => {
    if (!d[kind]) return;
    const [h, m] = d[`${kind}At` as 'morningAt' | 'eveningAt'].split(':').map(Number);
    const at = new Date(); at.setHours(h, m, 0, 0);
    const delay = at.getTime() - Date.now();
    if (delay <= 0) return;
    digestTimers.push(window.setTimeout(() => {
      const msg = digestMessage(kind, habits, [], todos as any, todayStr(), new Date().getDay());
      if (msg) onDue(msg.title, msg.body, kind);
    }, delay));
  });
};
