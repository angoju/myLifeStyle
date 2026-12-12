import React from 'react';
import { CalendarDays, Droplet, ListTodo, LucideIcon } from 'lucide-react';
import { getTrackerValues, getTrackerGoals } from '../services/storageService';
import { Todo } from '../types';

// "Daily summary" card on Today: three tiles for to-dos, water and the weekly review.
// To-do opens the to-do page, Week opens the weekly review, Water opens the water panel below.

export type QuickTile = 'todo' | 'water' | 'review';

interface Props { today: string; todos: Todo[]; open: QuickTile | null; onTap: (t: QuickTile) => void; reviewLabel: string }

interface Tile { id: QuickTile; Icon: LucideIcon; label: string; value: string; sub?: string; alert?: boolean; fill?: number; badge: string; glow: string; ring: string }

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
      badge: 'from-indigo-100 to-indigo-50 text-indigo-600 dark:from-indigo-500/25 dark:to-indigo-500/10 dark:text-indigo-300',
      glow: 'bg-indigo-400/25', ring: 'ring-indigo-300 dark:ring-indigo-500/50' },
    { id: 'water', Icon: Droplet, value: `${water}/${goals.water}`, label: water >= goals.water ? 'Goal reached' : 'Water', fill: Math.min(1, water / goals.water),
      badge: 'from-sky-100 to-sky-50 text-sky-600 dark:from-sky-500/25 dark:to-sky-500/10 dark:text-sky-300',
      glow: 'bg-sky-400/25', ring: 'ring-sky-300 dark:ring-sky-500/50' },
    { id: 'review', Icon: CalendarDays, value: 'Week', label: reviewLabel,
      badge: 'from-violet-100 to-violet-50 text-violet-600 dark:from-violet-500/25 dark:to-violet-500/10 dark:text-violet-300',
      glow: 'bg-violet-400/25', ring: 'ring-violet-300 dark:ring-violet-500/50' },
  ];

  return (
    <section className="surface px-4 pb-4 pt-4">
      <h2 className="text-[15px] font-bold leading-tight text-slate-900 dark:text-white">Daily summary</h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Today's metrics</p>
      <div className="mt-3.5 grid grid-cols-3 gap-2.5">
        {tiles.map(({ id, Icon, label, value, sub, alert, fill, badge, glow, ring }, i) => (
          <button key={id} onClick={() => onTap(id)} aria-pressed={open === id} aria-label={`${label}: ${value}`}
            style={{ animationDelay: `${i * 70}ms` }}
            className={`tile-in tile-shine group relative flex flex-col items-center overflow-hidden rounded-2xl border border-slate-200/80 bg-white px-1.5 pb-3.5 pt-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition duration-200 hover:-translate-y-0.5 hover:shadow-soft active:scale-95 dark:border-white/[0.07] dark:bg-white/[0.03] ${open === id ? `ring-2 ${ring}` : ''}`}>
            <span aria-hidden className={`pointer-events-none absolute -top-6 left-1/2 h-16 w-16 -translate-x-1/2 rounded-full blur-2xl ${glow}`} />
            <span className={`tile-float relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-[14px] bg-gradient-to-br ${badge}`} style={{ animationDelay: `${i * 0.6}s` }}>
              {fill !== undefined && fill > 0 && (
                <span aria-hidden className="water-fill absolute inset-x-0 bottom-0 bg-sky-400/30 dark:bg-sky-400/25" style={{ height: `${Math.round(fill * 100)}%` }} />
              )}
              <Icon size={23} strokeWidth={1.75} className="relative" />
              {alert && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-card" />}
            </span>
            <span className="mt-3 text-[17px] font-bold leading-none tracking-tight text-slate-900 tabular-nums dark:text-white">{value}</span>
            <span className="mt-1.5 max-w-full truncate text-[11px] leading-none text-slate-500 dark:text-slate-400">{label}</span>
            {sub && <span className="mt-1 max-w-full truncate text-[10px] font-semibold leading-none text-rose-500">{sub}</span>}
          </button>
        ))}
      </div>
    </section>
  );
};

export default HomeQuickTiles;
