import { DailyLog, Habit, HabitStatus, Todo } from '../types';
import { toLocalDateString, isMedicineHabit, getBestStreak, getOverallStreak } from './storageService';

// Numbers behind Insights, achievements and the weekly review. Everything is worked out
// from data already on the device, so it also works offline.

export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00`);
  d.setDate(d.getDate() + n);
  return toLocalDateString(d);
};
export const weekdayOf = (date: string) => new Date(`${date}T12:00`).getDay();
// Monday of the week the date is in.
export const weekStartOf = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface DayStat { date: string; scheduled: number; done: number; skipped: number; pct: number | null }

const scheduledOn = (habits: Habit[], date: string) => {
  const wd = weekdayOf(date);
  return habits.filter(h => h.enabled !== false && (!h.frequency || h.frequency.length === 0 || h.frequency.includes(wd)));
};

// Completion for each day, using today's habit list (old schedules aren't stored).
// pct is null when nothing was due, or when nothing at all was logged that day (app not used).
export const dayStats = (habits: Habit[], logs: DailyLog[], from: string, to: string, opts: { regularOnly?: boolean } = {}): DayStat[] => {
  const list = opts.regularOnly ? habits.filter(h => !isMedicineHabit(h)) : habits;
  const byDate = new Map<string, DailyLog[]>();
  logs.forEach(l => { if (l.date >= from && l.date <= to) byDate.set(l.date, [...(byDate.get(l.date) || []), l]); });
  const out: DayStat[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const due = scheduledOn(list, d);
    const ids = new Set(due.map(h => h.id));
    const dl = (byDate.get(d) || []).filter(l => ids.has(l.habitId));
    const done = new Set(dl.filter(l => l.status === HabitStatus.COMPLETED).map(l => l.habitId));
    const skipped = new Set(dl.filter(l => l.status === HabitStatus.SKIPPED && !done.has(l.habitId)).map(l => l.habitId)).size;
    const base = due.length - skipped;
    out.push({ date: d, scheduled: due.length, done: done.size, skipped, pct: base > 0 && (byDate.get(d)?.length || done.size) ? Math.round((done.size / base) * 100) : null });
  }
  return out;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// ---------- Levels & achievements ----------

export interface Badge {
  id: string;
  group: string;
  title: string;
  desc: string;
  emoji: string;
  earned: boolean;
  progress: number; // 0..1
  have: number;
  need: number;
}

export interface AchievementInput {
  habits: Habit[];
  logs: DailyLog[];
  todos: Todo[];
  water: Record<string, number>;
  steps: Record<string, number>;
  mood: Record<string, number>;
  goals: { water: number; steps: number };
  today: string;
}

const LEVEL_NAMES = ['Starter', 'Explorer', 'Builder', 'Achiever', 'Go-getter', 'Pro', 'Champion', 'Master', 'Grandmaster', 'Legend'];

export const levelFor = (xp: number) => {
  // Level n needs 100·n·(n−1) XP: 0, 200, 600, 1200, 2000, 3000, ...
  let n = 1;
  while (100 * (n + 1) * n <= xp) n++;
  const start = 100 * n * (n - 1), next = 100 * (n + 1) * n;
  return { level: n, name: LEVEL_NAMES[Math.min(n - 1, LEVEL_NAMES.length - 1)], xp, start, next, progress: (xp - start) / (next - start) };
};

export const computeAchievements = (inp: AchievementInput) => {
  const regular = new Set(inp.habits.filter(h => !isMedicineHabit(h)).map(h => h.id));
  const regLogs = inp.logs.filter(l => regular.has(l.habitId));
  const best = Math.max(getBestStreak(regLogs), getOverallStreak(regLogs));
  // One per habit per day, so study sessions don't count twice.
  const doneKeys = new Set(inp.logs.filter(l => l.status === HabitStatus.COMPLETED).map(l => `${l.habitId}|${l.date}`));
  const habitsDone = doneKeys.size;
  const medsDone = [...doneKeys].filter(k => { const h = inp.habits.find(x => x.id === k.split('|')[0]); return h && isMedicineHabit(h); }).length;
  const tasksDone = inp.todos.filter(t => !t.deleted).reduce((n, t) => n + (t.history?.length || 0) + (t.done ? 1 : 0), 0);
  const focusMin = inp.todos.reduce((n, t) => n + (t.focus || []).reduce((m, f) => m + f.minutes, 0), 0);
  const first = inp.logs.reduce((m, l) => (l.date < m ? l.date : m), inp.today);
  const perfect = dayStats(inp.habits, inp.logs, first, inp.today).filter(d => d.pct === 100).length;
  const waterDays = Object.values(inp.water).filter(v => v >= inp.goals.water).length;
  const stepDays = Object.values(inp.steps).filter(v => v >= inp.goals.steps).length;
  const moodDays = Object.keys(inp.mood).length;

  const xp = habitsDone * 10 + tasksDone * 5 + perfect * 25 + (waterDays + stepDays) * 10 + moodDays * 2 + Math.floor(focusMin / 5);

  const tiers: [string, string, string, number, number[], string[], string][] = [
    ['streak', 'Streaks', '🔥', best, [3, 7, 14, 30, 60, 100], ['On a roll', 'One week strong', 'Two weeks', 'Monthly master', 'Unstoppable', '100 days'], '{n}-day streak'],
    ['habits', 'Habits done', '✅', habitsDone, [10, 50, 100, 250, 500, 1000], ['First steps', 'Habit builder', 'Century', 'Committed', 'Dedicated', 'Thousand club'], '{n} habits done'],
    ['perfect', 'Perfect days', '🏆', perfect, [1, 7, 30, 100], ['Perfect day', 'Perfect week', 'Perfect month', 'Perfection'], '{n} perfect day{s}'],
    ['tasks', 'Tasks done', '📝', tasksDone, [10, 50, 100, 500], ['Getting things done', 'Task tamer', 'To-do hero', 'Productivity pro'], '{n} tasks done'],
    ['meds', 'Medicines', '💊', medsDone, [7, 30, 100, 365], ['Taking care', 'Health habit', 'Steady care', 'A year of care'], '{n} doses taken'],
    ['water', 'Water goal', '💧', waterDays, [1, 7, 30, 100], ['Hydrated', 'Water week', 'Water month', 'Ocean'], 'Water goal on {n} day{s}'],
    ['steps', 'Steps goal', '👟', stepDays, [1, 7, 30, 100], ['On the move', 'Walking week', 'Walking month', 'Marathoner'], 'Steps goal on {n} day{s}'],
    ['focus', 'Focus time', '🎯', focusMin, [60, 300, 1000], ['Focused hour', 'Deep worker', 'Flow master'], '{n} focus minutes'],
    ['mood', 'Mood check-ins', '😊', moodDays, [7, 30, 100], ['Self-aware', 'Mindful month', 'Know yourself'], '{n} mood check-ins'],
  ];
  const badges: Badge[] = [];
  tiers.forEach(([g, group, emoji, have, needs, names, desc]) => needs.forEach((need, i) => badges.push({
    id: `${g}-${need}`, group, emoji, title: names[i],
    desc: desc.replace('{n}', need.toLocaleString()).replace('{s}', need === 1 ? '' : 's'),
    have, need, earned: have >= need, progress: Math.min(1, have / need),
  })));
  return { badges, level: levelFor(xp), stats: { best, habitsDone, tasksDone, perfect, waterDays, stepDays, focusMin } };
};

// ---------- Weekly review ----------

export interface WeekReview {
  start: string; end: string;
  pct: number | null; prevPct: number | null;
  daysTracked: number;
  perHabit: { habit: Habit; done: number; due: number }[];
  bestDay: DayStat | null;
  topHabits: { habit: Habit; done: number; due: number }[];
  missed: { habit: Habit; done: number; due: number }[];
  meds: { taken: number; due: number } | null;
  tasksDone: number; tasksOpen: number; focusMin: number;
  water: number | null; steps: number | null; mood: number | null;
}

const weekPct = (stats: DayStat[]) => {
  const used = stats.filter(s => s.pct !== null);
  const done = used.reduce((n, s) => n + s.done, 0), base = used.reduce((n, s) => n + s.scheduled - s.skipped, 0);
  return base > 0 ? Math.round((done / base) * 100) : null;
};

export const weeklyReview = (start: string, inp: AchievementInput): WeekReview => {
  const end = addDays(start, 6);
  const last = end > inp.today ? inp.today : end;
  const stats = dayStats(inp.habits, inp.logs, start, last);
  const prev = dayStats(inp.habits, inp.logs, addDays(start, -7), addDays(start, -1));
  const per = inp.habits.filter(h => h.enabled !== false).map(habit => {
    let due = 0, done = 0;
    for (let d = start; d <= last; d = addDays(d, 1)) {
      if (habit.frequency?.length && !habit.frequency.includes(weekdayOf(d))) continue;
      due++;
      if (inp.logs.some(l => l.habitId === habit.id && l.date === d && l.status === HabitStatus.COMPLETED)) done++;
    }
    return { habit, done, due };
  }).filter(x => x.due > 0);
  const regular = per.filter(x => !isMedicineHabit(x.habit));
  const meds = per.filter(x => isMedicineHabit(x.habit));
  const inWeek = (d?: string) => !!d && d >= start && d <= end;
  const dayOfTs = (ts?: number) => (ts ? toLocalDateString(new Date(ts)) : undefined);
  const live = inp.todos.filter(t => !t.deleted);
  const vals = (m: Record<string, number>) => Object.entries(m).filter(([d, v]) => inWeek(d) && v > 0).map(([, v]) => v);
  const used = stats.filter(s => s.pct !== null);
  const top = [...regular].sort((a, b) => b.done / b.due - a.done / a.due || b.done - a.done).filter(x => x.done > 0).slice(0, 3);
  return {
    start, end,
    pct: weekPct(stats), prevPct: weekPct(prev),
    daysTracked: used.length,
    perHabit: per,
    bestDay: used.length ? used.reduce((b, s) => (s.pct! > b.pct! ? s : b)) : null,
    topHabits: top,
    missed: [...regular].sort((a, b) => a.done / a.due - b.done / b.due || b.due - a.due).filter(x => x.done < x.due && !top.includes(x)).slice(0, 3),
    meds: meds.length ? { taken: meds.reduce((n, x) => n + x.done, 0), due: meds.reduce((n, x) => n + x.due, 0) } : null,
    tasksDone: live.reduce((n, t) => n + (t.history || []).filter(inWeek).length + (t.done && inWeek(dayOfTs(t.doneAt)) ? 1 : 0), 0),
    tasksOpen: live.filter(t => !t.done && t.dueDate && t.dueDate <= end).length,
    focusMin: live.reduce((n, t) => n + (t.focus || []).filter(f => inWeek(f.date)).reduce((m, f) => m + f.minutes, 0), 0),
    water: avg(vals(inp.water)), steps: avg(vals(inp.steps)), mood: avg(vals(inp.mood)),
  };
};

// ---------- Patterns (Insights 2.0) ----------

export interface Pattern { id: string; emoji: string; title: string; detail: string; tone: 'good' | 'info' | 'warn' }

const MIN_DAYS = 3;

export const findPatterns = (inp: AchievementInput & { sleepIds: string[] }): { patterns: Pattern[]; weekdays: { day: string; pct: number | null }[]; hours: { label: string; count: number }[] } => {
  const from = addDays(inp.today, -55); // last 8 weeks
  const stats = dayStats(inp.habits, inp.logs, from, inp.today).filter(s => s.pct !== null);
  const pctOn = new Map(stats.map(s => [s.date, s.pct!]));
  const patterns: Pattern[] = [];

  // Best and weakest weekday.
  const byWd = DAY_NAMES.map((_, wd) => avg(stats.filter(s => weekdayOf(s.date) === wd).map(s => s.pct!)));
  const weekdays = [1, 2, 3, 4, 5, 6, 0].map(wd => ({ day: DAY_NAMES[wd].slice(0, 3), pct: byWd[wd] === null ? null : Math.round(byWd[wd]!) }));
  const ranked = byWd.map((v, wd) => ({ v, wd, n: stats.filter(s => weekdayOf(s.date) === wd).length })).filter(x => x.v !== null && x.n >= 2).sort((a, b) => b.v! - a.v!);
  if (ranked.length >= 3) {
    const b = ranked[0], w = ranked[ranked.length - 1];
    patterns.push({ id: 'best-day', emoji: '📅', tone: 'good', title: `${DAY_NAMES[b.wd]}s are your best day`, detail: `${Math.round(b.v!)}% of habits done on average.` });
    if (b.v! - w.v! >= 15) patterns.push({ id: 'weak-day', emoji: '⚠️', tone: 'warn', title: `${DAY_NAMES[w.wd]}s need a little help`, detail: `Only ${Math.round(w.v!)}% done. Try fewer or earlier habits that day.` });
  }

  // When habits actually get done.
  const slots = [['Early (before 8)', 0, 8], ['Morning (8–12)', 8, 12], ['Afternoon (12–5)', 12, 17], ['Evening (5–9)', 17, 21], ['Night (after 9)', 21, 24]] as const;
  const doneLogs = inp.logs.filter(l => l.status === HabitStatus.COMPLETED && l.date >= from && l.timestamp);
  const hours = slots.map(([label, a, b]) => ({ label, count: doneLogs.filter(l => { const h = new Date(l.timestamp).getHours(); return h >= a && h < b; }).length }));
  const total = hours.reduce((n, h) => n + h.count, 0);
  if (total >= 10) {
    const top = hours.reduce((b, h) => (h.count > b.count ? h : b));
    patterns.push({ id: 'best-time', emoji: '⏰', tone: 'info', title: `Your power time: ${top.label.toLowerCase()}`, detail: `${Math.round((top.count / total) * 100)}% of your check-ins happen then. Put hard habits in that window.` });
  }

  // Sleep -> next day's habits.
  if (inp.sleepIds.length) {
    const sleepBy = new Map<string, number>();
    inp.logs.filter(l => inp.sleepIds.includes(l.habitId) && l.status === HabitStatus.COMPLETED && l.value).forEach(l => sleepBy.set(l.date, (sleepBy.get(l.date) || 0) + (l.value || 0)));
    const good: number[] = [], short: number[] = [];
    sleepBy.forEach((mins, d) => { const p = pctOn.get(d); if (p === undefined) return; (mins >= 420 ? good : short).push(p); });
    if (good.length >= MIN_DAYS && short.length >= MIN_DAYS) {
      const g = Math.round(avg(good)!), s = Math.round(avg(short)!);
      patterns.push(g >= s
        ? { id: 'sleep', emoji: '😴', tone: 'good', title: g - s >= 5 ? 'Good sleep, better days' : 'Sleep and habits', detail: `${g}% done after a good night vs ${s}% after short sleep.` }
        : { id: 'sleep', emoji: '😴', tone: 'info', title: 'Sleep doesn\'t change your habits much', detail: `${g}% after 7h+ sleep, ${s}% after less.` });
    }
  }

  // Mood vs habits.
  const moodDays = Object.entries(inp.mood).filter(([d, v]) => v > 0 && pctOn.has(d));
  const happy = moodDays.filter(([, v]) => v >= 4).map(([d]) => pctOn.get(d)!), low = moodDays.filter(([, v]) => v <= 2).map(([d]) => pctOn.get(d)!);
  if (happy.length >= MIN_DAYS && low.length >= 2) {
    const h = Math.round(avg(happy)!), l = Math.round(avg(low)!);
    patterns.push({ id: 'mood', emoji: '😊', tone: h >= l ? 'good' : 'info', title: h >= l ? `Good-mood days: ${h}% done` : 'Low days don\'t stop you', detail: `${h}% done on 😀 days vs ${l}% on 😞 days.` });
  }
  // Which habit lifts your mood most.
  if (moodDays.length >= 7) {
    const rows = inp.habits.filter(hb => !isMedicineHabit(hb)).map(hb => {
      const on: number[] = [], off: number[] = [];
      moodDays.forEach(([d, v]) => (inp.logs.some(l => l.habitId === hb.id && l.date === d && l.status === HabitStatus.COMPLETED) ? on : off).push(v));
      return { hb, diff: on.length >= MIN_DAYS && off.length >= 2 ? avg(on)! - avg(off)! : 0, on: avg(on), off: avg(off) };
    }).sort((a, b) => b.diff - a.diff);
    if (rows[0] && rows[0].diff >= 0.4) patterns.push({ id: 'mood-habit', emoji: '✨', tone: 'good', title: `${rows[0].hb.title} lifts your mood`, detail: `Mood ${rows[0].on!.toFixed(1)}/5 on days you do it vs ${rows[0].off!.toFixed(1)} when you don't.` });
  }

  // Steps / water vs mood.
  const pair = (m: Record<string, number>, goal: number, label: string, emoji: string) => {
    const hit: number[] = [], miss: number[] = [];
    Object.entries(inp.mood).forEach(([d, v]) => { if (!v || m[d] === undefined) return; (m[d] >= goal ? hit : miss).push(v); });
    if (hit.length >= MIN_DAYS && miss.length >= 2 && avg(hit)! - avg(miss)! >= 0.3) {
      patterns.push({ id: `${label}-mood`, emoji, tone: 'good', title: `Hitting your ${label} goal = better mood`, detail: `Mood ${avg(hit)!.toFixed(1)}/5 on goal days vs ${avg(miss)!.toFixed(1)} otherwise.` });
    }
  };
  pair(inp.steps, inp.goals.steps, 'steps', '👟');
  pair(inp.water, inp.goals.water, 'water', '💧');

  return { patterns, weekdays, hours };
};
