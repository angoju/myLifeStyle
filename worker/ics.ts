// Builds the calendar feed (iCalendar / .ics) that Google Calendar and iPhone Calendar subscribe to.
// Habits become repeating events at their time; to-dos with a due date become events (with a
// time) or all-day events (without one). Times are local to the person's time zone (TZID).

export interface CalHabit { id: string; title: string; description?: string; time: string; category?: string; frequency?: number[]; enabled?: boolean }
export interface CalTodo { id: string; title: string; notes?: string; list?: string; dueDate?: string; time?: string; repeat?: string; done?: boolean; updatedAt?: number }

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// Escapes text and folds lines at 75 octets, as RFC 5545 asks.
const esc = (s = '') => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const fold = (line: string) => {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch; } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
};
const ymd = (d: string) => d.replace(/-/g, '');
const hm = (t: string) => t.slice(0, 5).replace(':', '') + '00';
const addMin = (t: string, mins: number) => {
  const m = Math.min(23 * 60 + 59, parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5), 10) + mins);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const nextDay = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const stamp = (ms = Date.now()) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const validTime = (t?: string) => !!t && /^\d{2}:\d{2}/.test(t);
const validDate = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

const RRULE: Record<string, string> = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY' };

export const buildIcs = (habits: CalHabit[], todos: CalTodo[], tz: string, todayLocal: string) => {
  const lines: string[] = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Daily Coach//the1243.com//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Daily Coach', `X-WR-TIMEZONE:${tz}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
  ];
  const now = stamp();

  // Habits with the same title and time (e.g. a medicine twice a day) stay separate events.
  for (const h of habits) {
    if (h.enabled === false || !validTime(h.time)) continue;
    const days = h.frequency && h.frequency.length ? h.frequency : [0, 1, 2, 3, 4, 5, 6];
    // Start on the first day the habit is actually on, so calendars don't add a stray one today.
    let start = todayLocal;
    for (let i = 0; i < 7 && !days.includes(new Date(`${start}T12:00:00Z`).getUTCDay()); i++) start = nextDay(start);
    lines.push('BEGIN:VEVENT',
      `UID:habit-${h.id}@the1243.com`, `DTSTAMP:${now}`,
      `DTSTART;TZID=${tz}:${ymd(start)}T${hm(h.time)}`, `DTEND;TZID=${tz}:${ymd(start)}T${hm(addMin(h.time, 15))}`,
      days.length === 7 ? 'RRULE:FREQ=DAILY' : `RRULE:FREQ=WEEKLY;BYDAY=${days.map(d => DAYS[d]).join(',')}`,
      `SUMMARY:${esc(h.title)}`, `CATEGORIES:${esc(h.category || 'Habit')}`,
      ...(h.description ? [`DESCRIPTION:${esc(h.description)}`] : []),
      'TRANSP:TRANSPARENT', 'END:VEVENT');
  }

  for (const t of todos) {
    if (!validDate(t.dueDate)) continue;
    const timed = validTime(t.time);
    const rule = t.repeat && RRULE[t.repeat] && !t.done ? [`RRULE:${RRULE[t.repeat]}`] : [];
    lines.push('BEGIN:VEVENT',
      `UID:todo-${t.id}@the1243.com`, `DTSTAMP:${t.updatedAt ? stamp(t.updatedAt) : now}`,
      ...(timed
        ? [`DTSTART;TZID=${tz}:${ymd(t.dueDate!)}T${hm(t.time!)}`, `DTEND;TZID=${tz}:${ymd(t.dueDate!)}T${hm(addMin(t.time!, 30))}`]
        : [`DTSTART;VALUE=DATE:${ymd(t.dueDate!)}`, `DTEND;VALUE=DATE:${ymd(nextDay(t.dueDate!))}`]),
      ...rule,
      `SUMMARY:${t.done ? '✓ ' : ''}${esc(t.title)}`, `CATEGORIES:${esc(t.list || 'To-do')}`,
      ...(t.notes ? [`DESCRIPTION:${esc(t.notes)}`] : []),
      'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
};
