import React, { useMemo, useState } from 'react';
import { X, ChevronLeft, ChevronRight, CalendarCheck, TrendingUp, TrendingDown, Pill, ListChecks, Droplets, Footprints, Smile, Target, Check } from 'lucide-react';
import { Habit } from '../types';
import { AchievementInput, weeklyReview, addDays, weekStartOf, DAY_NAMES, weekdayOf } from '../services/insightsService';
import { getSettings, saveSettings, isMedicineHabit } from '../services/storageService';

// Sunday review: how the week went (habits, medicines, tasks, trackers) and a plan for next week.

const fmt = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const MOOD_FACE = ['', '😞', '😕', '😐', '🙂', '😄'];

// Which week to show first: this week from Saturday on, otherwise the week that just ended.
export const defaultReviewWeek = (today: string) => {
  const wd = weekdayOf(today);
  return wd === 0 || wd === 6 ? weekStartOf(today) : addDays(weekStartOf(today), -7);
};

interface Props { input: AchievementInput; habits: Habit[]; onClose: () => void; onPlanSaved?: () => void }

const WeeklyReview: React.FC<Props> = ({ input, habits, onClose, onPlanSaved }) => {
  const [start, setStart] = useState(() => defaultReviewWeek(input.today));
  const r = useMemo(() => weeklyReview(start, input), [start, input]);
  const nextStart = addDays(start, 7);
  const plans = getSettings().weekPlans || {};
  const lastPlan = plans[start];
  const [focus, setFocus] = useState<string[]>(() => plans[nextStart]?.focus || r.missed.map(m => m.habit.id).slice(0, 2));
  const [note, setNote] = useState(() => plans[nextStart]?.note || '');
  const [saved, setSaved] = useState(!!plans[nextStart]);
  // Changing week reloads that week's plan.
  const [shownFor, setShownFor] = useState(nextStart);
  if (shownFor !== nextStart) {
    setShownFor(nextStart);
    setFocus(plans[nextStart]?.focus || []);
    setNote(plans[nextStart]?.note || '');
    setSaved(!!plans[nextStart]);
  }

  const choices: Habit[] = [...new Map<string, Habit>(habits.filter(h => h.enabled !== false && !isMedicineHabit(h)).map(h => [h.title.toLowerCase(), h])).values()];
  const toggle = (id: string) => { setSaved(false); setFocus(f => (f.includes(id) ? f.filter(x => x !== id) : f.length >= 3 ? f : [...f, id])); };
  const savePlan = () => {
    const s = getSettings();
    // Keep the last 12 weeks of plans.
    const all = { ...(s.weekPlans || {}), [nextStart]: { focus, note: note.trim() || undefined, createdAt: Date.now() } };
    const kept = Object.fromEntries(Object.entries(all).sort(([a], [b]) => b.localeCompare(a)).slice(0, 12));
    saveSettings({ ...s, weekPlans: kept });
    setSaved(true);
    onPlanSaved?.();
  };

  const diff = r.pct !== null && r.prevPct !== null ? r.pct - r.prevPct : null;
  const isCurrent = start === weekStartOf(input.today);
  const tile = (Icon: React.ElementType, label: string, value: string, sub: string, tint: string) => (
    <div className="rounded-2xl bg-slate-50 p-3 dark:bg-white/[0.04]">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"><span className={`flex h-5 w-5 items-center justify-center rounded-md text-white ${tint}`}><Icon size={11} /></span>{label}</div>
      <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900 dark:text-white">{value}</p>
      <p className="text-[11px] text-slate-400">{sub}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-in slide-in-from-bottom-10 dark:bg-card sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white"><CalendarCheck size={18} /></div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">Weekly review</h2>
              <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <button onClick={() => setStart(addDays(start, -7))} aria-label="Previous week" className="rounded p-0.5 hover:bg-slate-100 dark:hover:bg-white/[0.06]"><ChevronLeft size={14} /></button>
                <span className="tabular-nums">{fmt(r.start)} – {fmt(r.end)}{isCurrent ? ' · this week' : ''}</span>
                <button onClick={() => setStart(addDays(start, 7))} disabled={isCurrent} aria-label="Next week" className="rounded p-0.5 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-white/[0.06]"><ChevronRight size={14} /></button>
              </div>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20} /></button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Headline */}
          <div className="rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 p-4 text-white">
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">Habits done</p>
            <div className="mt-1 flex items-end gap-3">
              <span className="text-4xl font-extrabold tabular-nums leading-none">{r.pct ?? '–'}{r.pct !== null && '%'}</span>
              {diff !== null && (
                <span className="mb-0.5 inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">
                  {diff >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {diff >= 0 ? '+' : ''}{diff} pts vs last week
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-white/85">
              {r.daysTracked === 0 ? 'Nothing logged this week yet.'
                : r.pct !== null && r.pct >= 80 ? 'Brilliant week. Keep this rhythm going!'
                : r.pct !== null && r.pct >= 50 ? 'Solid week. A small push and you are at 80%.'
                : 'A tough week. Pick one or two habits to focus on next week.'}
              {r.bestDay && r.daysTracked > 1 && ` Best day: ${DAY_NAMES[weekdayOf(r.bestDay.date)]} (${r.bestDay.pct}%).`}
            </p>
          </div>

          {lastPlan && lastPlan.focus.length > 0 && (
            <div className="rounded-2xl border border-violet-200 p-3 dark:border-violet-500/25">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">Your focus this week</p>
              {lastPlan.focus.map(id => {
                const h = habits.find(x => x.id === id); if (!h) return null;
                const row = r.perHabit.find(x => x.habit.id === id) || null;
                return <p key={id} className="flex justify-between text-sm text-slate-700 dark:text-slate-200"><span>{h.title}</span>{row && <span className="font-semibold tabular-nums">{row.done}/{row.due}</span>}</p>;
              })}
              {lastPlan.note && <p className="mt-1 text-xs italic text-slate-500">“{lastPlan.note}”</p>}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {r.meds && tile(Pill, 'Medicines', `${Math.round((r.meds.taken / Math.max(1, r.meds.due)) * 100)}%`, `${r.meds.taken} of ${r.meds.due} doses`, 'bg-rose-500')}
            {tile(ListChecks, 'Tasks', `${r.tasksDone}`, r.tasksOpen ? `done · ${r.tasksOpen} still open` : 'done', 'bg-indigo-500')}
            {r.focusMin > 0 && tile(Target, 'Focus', `${Math.floor(r.focusMin / 60)}h ${r.focusMin % 60}m`, 'with the focus timer', 'bg-violet-500')}
            {r.water !== null && tile(Droplets, 'Water', `${r.water.toFixed(1)}`, `glasses a day (goal ${input.goals.water})`, 'bg-sky-500')}
            {r.steps !== null && tile(Footprints, 'Steps', `${Math.round(r.steps).toLocaleString()}`, `a day (goal ${input.goals.steps.toLocaleString()})`, 'bg-emerald-500')}
            {r.mood !== null && tile(Smile, 'Mood', `${MOOD_FACE[Math.round(r.mood)]} ${r.mood.toFixed(1)}`, 'average out of 5', 'bg-amber-500')}
          </div>

          {r.topHabits.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">🌟 Strongest habits</h3>
              {r.topHabits.map(x => (
                <div key={x.habit.id} className="flex items-center justify-between py-1 text-sm"><span className="truncate text-slate-700 dark:text-slate-200">{x.habit.title}</span><span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{x.done}/{x.due}</span></div>
              ))}
            </div>
          )}
          {r.missed.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">🎯 Missed most</h3>
              {r.missed.map(x => (
                <div key={x.habit.id} className="flex items-center justify-between py-1 text-sm"><span className="truncate text-slate-700 dark:text-slate-200">{x.habit.title}</span><span className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">{x.done}/{x.due}</span></div>
              ))}
            </div>
          )}

          {/* Plan */}
          <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/[0.04]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Plan for next week ({fmt(nextStart)} – {fmt(addDays(nextStart, 6))})</h3>
            <p className="mb-3 mt-0.5 text-xs text-slate-500 dark:text-slate-400">Pick up to 3 habits to focus on. They show on Today next week.</p>
            {choices.length === 0 ? <p className="text-xs text-slate-400">Add habits to plan your week.</p> : (
              <div className="flex flex-wrap gap-1.5">
                {choices.map(h => {
                  const on = focus.includes(h.id);
                  return (
                    <button key={h.id} onClick={() => toggle(h.id)} aria-pressed={on}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition active:scale-95 ${on ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-slate-600 ring-slate-200 dark:bg-white/[0.04] dark:text-slate-300 dark:ring-white/10'}`}>
                      {on && <Check size={12} strokeWidth={3} />}{h.title}
                    </button>
                  );
                })}
              </div>
            )}
            <textarea value={note} onChange={e => { setNote(e.target.value); setSaved(false); }} rows={2} maxLength={200} placeholder="One goal or note for the week (optional)"
              className="field mt-3 !py-2.5 resize-none" />
            <button onClick={savePlan} disabled={saved || (!focus.length && !note.trim())} className="btn-primary mt-3 w-full">
              {saved ? <><Check size={16} /> Plan saved</> : 'Save plan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WeeklyReview;
