import React from 'react';
import { CalendarDays, Droplet, ListTodo, LucideIcon } from 'lucide-react';
import { getTrackerValues, getTrackerGoals } from '../services/storageService';
import { Todo } from '../types';

// "Daily summary" card on Today: three tiles for to-dos, water and the weekly review.
// To-do opens the to-do page, Week opens the weekly review, Water opens the water panel below.

export type QuickTile = 'todo' | 'water' | 'review';

interface Props { today: string; todos: Todo[]; open: QuickTile | null; onTap: (t: QuickTile) => void; reviewLabel: string }

interface Tile { id: QuickTile; Icon: LucideIcon; label: string; value: string; sub?: string; alert?: boolean; fill?: number; badge: string; icon: string; bar: string; glow: string; ring: string }

const HomeQuickTiles: React.FC<Props> = ({ today, todos, open, onTap, reviewLabel }) => {
  const goals = getTrackerGoals();
  const water = getTrackerValues('water')[today] || 0;
  const openTodos = todos.filter(t => !t.done);
  const dueToday = openTodos.filter(t => t.dueDate === today).length;
  const overdue = openTodos.filter(t => t.dueDate && t.dueDate < today).length;
  const todoValue = dueToday + overdue;

  const tiles: Tile[] = [
    { id: 'todo', Icon: ListTodo, value: String(todoValue || openTodos.length), label: todoValue ? 'Due today' : 'To-do',
      sub: overdue ? `${overdue} overdue` : undefined, alert: overdue > 0,
      badge: 'from-violet-50 to-purple-100 border-violet-200/70 shadow-violet-200/60 dark:from-violet-500/20 dark:to-purple-500/[0.08] dark:border-violet-400/20 dark:shadow-none',
      icon: 'text-violet-600 dark:text-violet-300', bar: 'bg-violet-500', glow: 'bg-violet-200/70 dark:bg-violet-500/20', ring: 'ring-indigo-300 dark:ring-indigo-400/60' },
    { id: 'water', Icon: Droplet, value: `${water}/${goals.water}`, label: water >= goals.water ? 'Goal reached' : 'Water', fill: Math.min(1, water / goals.water),
      badge: 'from-emerald-50 to-teal-100 border-emerald-200/70 shadow-emerald-200/60 dark:from-emerald-500/20 dark:to-teal-500/[0.08] dark:border-emerald-400/20 dark:shadow-none',
      icon: 'text-emerald-600 dark:text-emerald-300', bar: 'bg-emerald-500', glow: 'bg-emerald-200/70 dark:bg-emerald-500/20', ring: 'ring-emerald-300 dark:ring-emerald-400/60' },
    { id: 'review', Icon: CalendarDays, value: 'Week', label: reviewLabel,
      badge: 'from-pink-50 to-rose-100 border-pink-200/70 shadow-pink-200/60 dark:from-pink-500/20 dark:to-rose-500/[0.08] dark:border-pink-400/20 dark:shadow-none',
      icon: 'text-pink-600 dark:text-pink-300', bar: 'bg-pink-500', glow: 'bg-pink-200/70 dark:bg-pink-500/20', ring: 'ring-pink-300 dark:ring-pink-400/60' },
  ];

  return (
    <section className="surface px-4 pb-4 pt-4">
      <h2 className="text-[15px] font-bold leading-tight text-slate-900 dark:text-white">Daily summary</h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Today's metrics</p>
      <div className="mt-3.5 grid grid-cols-3 gap-2.5">
        {tiles.map(({ id, Icon, label, value, sub, alert, fill, badge, icon, bar, glow, ring }, i) => (
          <button key={id} onClick={() => onTap(id)} aria-pressed={open === id} aria-label={`${label}: ${value}`}
            style={{ animationDelay: `${i * 70}ms` }}
            className={`tile-in tile-shine group relative flex flex-col items-center overflow-hidden rounded-2xl border bg-gradient-to-br px-1.5 pb-3.5 pt-4 text-slate-900 shadow-md dark:text-white ring-offset-2 ring-offset-white transition duration-200 hover:-translate-y-0.5 active:scale-95 dark:ring-offset-card ${badge} ${open === id ? `ring-2 ${ring}` : ''}`}>
            <span aria-hidden className={`pointer-events-none absolute -right-5 -top-5 h-16 w-16 rounded-full blur-xl ${glow}`} />
            <span aria-hidden className="pointer-events-none absolute -bottom-8 -left-6 h-20 w-20 rounded-full border-[10px] border-white/50 dark:border-white/[0.04]" />
            <span className="tile-float relative flex h-12 items-center justify-center" style={{ animationDelay: `${i * 0.6}s` }}>
              <Icon size={36} strokeWidth={1.9} className={icon} />
              {alert && <span className="absolute -right-1.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-card" />}
            </span>
            <span className="relative mt-3 text-[18px] font-extrabold leading-none tracking-tight tabular-nums">{value}</span>
            <span className="relative mt-1.5 max-w-full truncate text-[11px] font-medium leading-none text-slate-500 dark:text-slate-400">{label}</span>
            {fill !== undefined && (
              <span aria-hidden className="relative mt-2 h-1 w-3/5 overflow-hidden rounded-full bg-white/80 dark:bg-white/10">
                <span className={`water-bar block h-full rounded-full ${bar}`} style={{ width: `${Math.round(fill * 100)}%` }} />
              </span>
            )}
            {sub && <span className="relative mt-1.5 max-w-full truncate rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold leading-none text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">{sub}</span>}
          </button>
        ))}
      </div>
    </section>
  );
};

export default HomeQuickTiles;
