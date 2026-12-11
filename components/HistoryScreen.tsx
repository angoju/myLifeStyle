import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowLeft, Check, SkipForward, X, Clock } from 'lucide-react';
import { DailyLog, Habit, HabitStatus } from '../types';
import { getLogs, toLocalDateString, isMedicineHabit } from '../services/storageService';
import { getHabitIcon, formatDuration } from './HabitCard';

interface HistoryScreenProps {
  habits: Habit[];
}

type DayState = 'done' | 'skipped' | 'missed' | 'upcoming';

interface DayEntry { habit: Habit; state: DayState; log?: DailyLog; value: number }

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const parseDate = (ds: string) => { const [y, m, d] = ds.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const nowHHMM = () => { const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; };

// What happened to each scheduled habit on a given day.
const entriesFor = (ds: string, habits: Habit[], logsByDate: Map<string, DailyLog[]>, todayStr: string): DayEntry[] => {
  const weekday = parseDate(ds).getDay();
  const dayLogs = logsByDate.get(ds) || [];
  const isToday = ds === todayStr;
  const now = nowHHMM();
  return habits
    .filter(h => h.enabled !== false && (!h.frequency || h.frequency.length === 0 || h.frequency.includes(weekday)))
    .sort((a, b) => a.time.localeCompare(b.time))
    .map(habit => {
      const logs = dayLogs.filter(l => l.habitId === habit.id);
      const done = logs.filter(l => l.status === HabitStatus.COMPLETED);
      const value = done.reduce((s, l) => s + (l.value || 0), 0);
      if (done.length) return { habit, state: 'done' as DayState, log: done.reduce((a, b) => (a.timestamp < b.timestamp ? a : b)), value };
      if (logs.some(l => l.status === HabitStatus.SKIPPED)) return { habit, state: 'skipped' as DayState, value };
      return { habit, state: (isToday && habit.time > now ? 'upcoming' : 'missed') as DayState, value };
    });
};

const HistoryScreen: React.FC<HistoryScreenProps> = ({ habits }) => {
  const todayStr = toLocalDateString(new Date());
  const logs = useMemo(() => getLogs(), []);
  const logsByDate = useMemo(() => {
    const m = new Map<string, DailyLog[]>();
    logs.forEach(l => { const list = m.get(l.date) || []; list.push(l); m.set(l.date, list); });
    return m;
  }, [logs]);
  // Days before the first thing was logged aren't judged (the habits may not have existed yet).
  const firstDate = useMemo(() => logs.map(l => l.date).sort()[0] || todayStr, [logs, todayStr]);

  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(todayStr);
  const [openCat, setOpenCat] = useState<string | null>(null);
  const dayRef = useRef<HTMLElement>(null);
  const showDay = () => window.setTimeout(() => dayRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);

  const tracked = (ds: string) => ds >= firstDate && ds <= todayStr;

  const cells = useMemo(() => {
    const start = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const ds = toLocalDateString(d);
      let stats: { done: number; total: number } | null = null;
      if (tracked(ds)) {
        const e = entriesFor(ds, habits, logsByDate, todayStr).filter(x => x.state !== 'skipped' && x.state !== 'upcoming');
        stats = { done: e.filter(x => x.state === 'done').length, total: e.length };
      }
      return { d, ds, inMonth: d.getMonth() === month.getMonth(), stats };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, habits, logsByDate, todayStr, firstDate]);

  const dayEntries = useMemo(() => (tracked(selected) || selected > todayStr ? entriesFor(selected, habits, logsByDate, todayStr) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected, habits, logsByDate, todayStr, firstDate]);
  const isFuture = selected > todayStr;
  const categories = [...new Set<string>(dayEntries.map(e => e.habit.category))];

  const shiftMonth = (n: number) => setMonth(m => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const goToday = () => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSelected(todayStr); setOpenCat(null); };
  const pick = (ds: string, inMonth: boolean, d: Date) => {
    setSelected(ds); setOpenCat(null); showDay();
    if (!inMonth) setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
  };

  const dot = (s: { done: number; total: number } | null) => {
    if (!s || s.total === 0) return null;
    const ratio = s.done / s.total;
    const cls = ratio === 1 ? 'bg-emerald-500' : ratio === 0 ? 'bg-rose-400' : 'bg-amber-400';
    return (
      <div className="mt-auto w-full px-1 pb-1">
        <div className="h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
          <div className={`h-full rounded-full ${cls}`} style={{ width: `${Math.max(ratio, 0.12) * 100}%` }} />
        </div>
        <p className="mt-0.5 text-center text-[9px] font-semibold tabular-nums text-slate-400">{s.done}/{s.total}</p>
      </div>
    );
  };

  const selDate = parseDate(selected);
  const stateBadge = (e: DayEntry) => {
    if (e.state === 'done') return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
        <Check size={12} strokeWidth={3} /> {e.value > 0 ? formatDuration(e.value) : e.log ? `${isMedicineHabit(e.habit) ? 'Taken' : 'Done'} ${new Date(e.log.timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })}` : 'Done'}
      </span>
    );
    if (e.state === 'skipped') return <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400"><SkipForward size={12} /> Skipped</span>;
    if (e.state === 'missed') return <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400"><X size={12} strokeWidth={3} /> Missed</span>;
    return <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400"><Clock size={12} /> Upcoming</span>;
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-end justify-between px-1 pt-6">
        <h1 className="text-[28px] tracking-tight text-slate-900 dark:text-white">
          <span className="font-bold">{month.toLocaleDateString('en-US', { month: 'long' })}</span>{' '}
          <span className="font-normal text-slate-500 dark:text-slate-400">{month.getFullYear()}</span>
        </h1>
        <div className="flex items-center gap-1.5">
          <button onClick={() => shiftMonth(-1)} aria-label="Previous month" className="icon-btn !h-8 !w-8 bg-slate-100 dark:bg-white/[0.06]"><ChevronLeft size={17} /></button>
          <button onClick={goToday} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-200">Today</button>
          <button onClick={() => shiftMonth(1)} aria-label="Next month" className="icon-btn !h-8 !w-8 bg-slate-100 dark:bg-white/[0.06]"><ChevronRight size={17} /></button>
        </div>
      </div>

      <div className="surface overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-100 dark:border-white/[0.06]">
          {WEEKDAYS.map((w, i) => (
            <div key={w} className={`py-2 text-center text-[11px] font-semibold uppercase tracking-wide ${i === 0 ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>{w}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map(({ d, ds, inMonth, stats }, i) => {
            const isToday = ds === todayStr;
            const isSel = ds === selected;
            return (
              <button
                key={ds}
                onClick={() => pick(ds, inMonth, d)}
                aria-label={d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                aria-pressed={isSel}
                className={`relative flex h-[62px] flex-col items-center border-slate-100 pt-1.5 transition dark:border-white/[0.06] ${i % 7 !== 6 ? 'border-r' : ''} ${i < 35 ? 'border-b' : ''} ${d.getDay() === 0 ? 'bg-slate-50/70 dark:bg-white/[0.015]' : ''} ${isSel ? '!bg-primary-50 dark:!bg-primary/10' : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'}`}
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums ${
                  isToday ? 'bg-rose-500 text-white' : isSel ? 'text-primary dark:text-primary-400' : inMonth ? 'text-slate-800 dark:text-slate-100' : 'text-slate-300 dark:text-slate-600'
                }`}>{d.getDate()}</span>
                {inMonth && dot(stats)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected day */}
      <section ref={dayRef} className="scroll-mt-4 space-y-3">
        <div className="flex items-center gap-2 px-1">
          {openCat && <button onClick={() => setOpenCat(null)} aria-label="Back to categories" className="icon-btn !h-8 !w-8"><ArrowLeft size={17} /></button>}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">{openCat ?? selDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
            {openCat && <p className="text-xs text-slate-400">{selDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>}
          </div>
        </div>

        {!tracked(selected) && !isFuture ? (
          <div className="surface px-5 py-8 text-center text-sm text-slate-400">Nothing tracked on this day.</div>
        ) : dayEntries.length === 0 ? (
          <div className="surface px-5 py-8 text-center text-sm text-slate-400">No habits scheduled on this day.</div>
        ) : !openCat ? (
          <div className="grid grid-cols-2 gap-3">
            {categories.map((cat, i) => {
              const list = dayEntries.filter(e => e.habit.category === cat);
              const done = list.filter(e => e.state === 'done').length;
              const missed = list.filter(e => e.state === 'missed').length;
              const counted = list.filter(e => e.state !== 'skipped' && e.state !== 'upcoming').length;
              const allDone = counted > 0 && done === counted && !list.some(e => e.state === 'upcoming');
              return (
                <button key={cat} onClick={() => { setOpenCat(cat); showDay(); }} aria-label={`Open ${cat} on this day`}
                  className={`row-in surface flex min-h-[120px] flex-col p-3.5 text-left transition active:scale-[0.98] ${allDone ? '!border-emerald-200 !bg-emerald-50/60 dark:!border-emerald-500/25 dark:!bg-emerald-500/[0.07]' : ''}`}
                  style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="flex items-start justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06]">{getHabitIcon('', cat)}</div>
                    <ChevronRight size={17} className="text-slate-300 dark:text-slate-600" />
                  </div>
                  <p className="mt-2.5 text-[15px] font-semibold text-slate-900 dark:text-white">{cat}</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">{isFuture ? `${list.length} planned` : `${done} of ${list.length} done`}</p>
                  {missed > 0 && <p className="mt-auto pt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">{missed} missed</p>}
                </button>
              );
            })}
          </div>
        ) : (
          <ul className="surface divide-y divide-slate-100 overflow-hidden dark:divide-white/[0.06]">
            {dayEntries.filter(e => e.habit.category === openCat).map(e => (
              <li key={e.habit.id} className="row-in flex items-center gap-3 px-3.5 py-3">
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${e.state === 'done' ? 'bg-emerald-100 dark:bg-emerald-500/15' : 'bg-slate-100 dark:bg-white/[0.06]'}`}>
                  {getHabitIcon(e.habit.title, e.habit.category)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-semibold ${e.state === 'skipped' ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}`}>{e.habit.title}</p>
                  <p className="text-[11px] font-medium tabular-nums text-slate-400">{e.habit.time}</p>
                </div>
                {isFuture ? <span className="text-[11px] font-semibold text-slate-400">Planned</span> : stateBadge(e)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default HistoryScreen;
