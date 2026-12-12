import React from 'react';
import { Check, ListTodo, Sparkles, Pill, ChevronRight } from 'lucide-react';
import { Habit, HabitStatus, Todo, CategoryKind } from '../types';
import { friendlyTime, todayStr } from '../services/todoService';

// Today's habits and to-dos in one list, in time order.
interface Props {
  habits: Habit[];                      // today's habits
  statusOf: (h: Habit) => HabitStatus | undefined;
  kindOf: (h: Habit) => CategoryKind;
  isMedicine: (h: Habit) => boolean;
  todos: Todo[];
  onHabitDone: (h: Habit, done: boolean) => void;
  onHabitOpen: (h: Habit) => void;      // for habits that need a value (minutes, sleep)
  onTodoToggle: (t: Todo) => void;
  onTodoOpen: (t: Todo) => void;
}

type Item =
  | { kind: 'habit'; time: string; h: Habit; done: boolean; skipped: boolean }
  | { kind: 'todo'; time: string; t: Todo; done: boolean };

const nowHHMM = () => { const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; };

const TodayTimeline: React.FC<Props> = ({ habits, statusOf, kindOf, isMedicine, todos, onHabitDone, onHabitOpen, onTodoToggle, onTodoOpen }) => {
  const today = todayStr();
  const doneToday = (t: Todo) => t.done && !!t.doneAt && new Date(t.doneAt).toDateString() === new Date().toDateString();
  const todayTodos = todos.filter(t => (t.dueDate === today && !t.done) || doneToday(t) || (!t.done && t.dueDate && t.dueDate < today));
  const items: Item[] = [
    ...habits.map(h => { const st = statusOf(h); return { kind: 'habit' as const, time: h.time, h, done: st === HabitStatus.COMPLETED, skipped: st === HabitStatus.SKIPPED }; }),
    ...todayTodos.map(t => ({ kind: 'todo' as const, time: t.dueDate && t.dueDate < today ? '00:00' : t.time || '', t, done: t.done })),
  ];
  const timed = items.filter(i => i.time).sort((a, b) => a.time.localeCompare(b.time));
  const anytime = items.filter(i => !i.time);
  const now = nowHHMM();
  const nextIdx = timed.findIndex(i => !i.done && i.time >= now);

  const row = (i: Item, key: string, isNext: boolean) => {
    const title = i.kind === 'habit' ? i.h.title : i.t.title;
    const late = !i.done && i.time && i.time < now && !(i.kind === 'habit' && i.skipped);
    const overdueTask = i.kind === 'todo' && i.t.dueDate && i.t.dueDate < today;
    const needsValue = i.kind === 'habit' && kindOf(i.h) !== 'simple';
    const toggle = () => {
      if (i.kind === 'todo') return onTodoToggle(i.t);
      if (needsValue && !i.done) return onHabitOpen(i.h);
      onHabitDone(i.h, !i.done);
    };
    const open = () => (i.kind === 'todo' ? onTodoOpen(i.t) : onHabitOpen(i.h));
    return (
      <li key={key} className="relative flex gap-3 pl-1">
        <div className="w-14 shrink-0 pt-3 text-right text-[11px] font-bold tabular-nums text-slate-400">
          {overdueTask ? <span className="text-rose-500">Overdue</span> : i.time ? friendlyTime(i.time).replace(' ', ' ') : ''}
        </div>
        <div className="relative flex flex-col items-center">
          <span className="absolute top-0 bottom-0 w-px bg-slate-200 dark:bg-white/10" />
          <button onClick={toggle} aria-label={i.done ? `Undo ${title}` : needsValue ? `Log ${title}` : `Mark ${title} done`}
            className={`relative z-[1] mt-2.5 flex h-6 w-6 items-center justify-center border-2 transition active:scale-90 ${i.kind === 'todo' ? 'rounded-md' : 'rounded-full'} ${i.done ? 'border-emerald-500 bg-emerald-500 text-white' : isNext ? 'border-primary bg-white dark:bg-card' : late ? 'border-rose-300 bg-white dark:border-rose-500/50 dark:bg-card' : 'border-slate-300 bg-white dark:border-white/20 dark:bg-card'}`}>
            {i.done && <Check size={13} strokeWidth={3.5} />}
          </button>
        </div>
        <button onClick={open} className={`mb-1.5 flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.03] ${isNext ? 'bg-primary-50/70 ring-1 ring-primary-100 dark:bg-primary/10 dark:ring-primary/20' : ''}`}>
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-sm font-semibold ${i.done ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}`}>{title}</span>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-slate-400">
              {i.kind === 'todo'
                ? <><ListTodo size={11} className="text-sky-500" /> Task · {i.t.list}</>
                : isMedicine(i.h) ? <><Pill size={11} className="text-rose-400" /> {i.h.category}</>
                : <><Sparkles size={11} className="text-primary" /> Habit · {i.h.category}</>}
              {i.kind === 'habit' && i.skipped && ' · skipped'}
              {isNext && <span className="ml-1 rounded bg-primary px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-white">Next</span>}
            </span>
          </span>
          {needsValue && !i.done && <ChevronRight size={16} className="text-slate-300" />}
        </button>
      </li>
    );
  };

  if (!items.length) return <p className="surface px-4 py-8 text-center text-sm text-slate-400">Nothing planned for today yet.</p>;
  return (
    <section className="surface row-in px-2 py-3">
      <ul>{timed.map((i, k) => row(i, `${i.kind}-${i.kind === 'habit' ? i.h.id : i.t.id}`, k === nextIdx))}</ul>
      {anytime.length > 0 && (
        <>
          <p className="mt-2 mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">Anytime today</p>
          <ul>{anytime.map(i => row(i, `${i.kind}-${i.kind === 'habit' ? i.h.id : i.t.id}`, false))}</ul>
        </>
      )}
    </section>
  );
};

export default TodayTimeline;
