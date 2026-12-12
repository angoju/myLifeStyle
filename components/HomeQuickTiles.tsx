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
      badge: 'from-indigo-500 via-violet-500 to-purple-600 shadow-indigo-500/40',
      glow: 'bg-fuchsia-300/40', ring: 'ring-indigo-300 dark:ring-indigo-400/60' },
    { id: 'water', Icon: Droplet, value: `${water}/${goals.water}`, label: water >= goals.water ? 'Goal reached' : 'Water', fill: Math.min(1, water / goals.water),
      badge: 'from-emerald-300 via-emerald-400 to-teal-500 shadow-emerald-500/40',
      glow: 'bg-lime-200/50', ring: 'ring-emerald-300 dark:ring-emerald-400/60' },
    { id: 'review', Icon: CalendarDays, value: 'Week', label: reviewLabel,
      badge: 'from-fuchsia-500 via-pink-500 to-rose-500 shadow-pink-500/40',
      glow: 'bg-amber-200/50', ring: 'ring-pink-300 dark:ring-pink-400/60' },
  ];

  return (
    <section className="surface px-4 pb-4 pt-4">
      <h2 className="text-[15px] font-bold leading-tight text-slate-900 dark:text-white">Daily summary</h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Today's metrics</p>
      <div className="mt-3.5 grid grid-cols-3 gap-2.5">
        {tiles.map(({ id, Icon, label, value, sub, alert, fill, badge, glow, ring }, i) => (
          <button key={id} onClick={() => onTap(id)} aria-pressed={open === id} aria-label={`${label}: ${value}`}
            style={{ animationDelay: `${i * 70}ms` }}
            className={`tile-in tile-shine group relative flex flex-col items-center overflow-hidden rounded-2xl bg-gradient-to-br px-1.5 pb-3.5 pt-4 text-white shadow-lg ring-offset-2 ring-offset-white transition duration-200 hover:-translate-y-0.5 active:scale-95 dark:ring-offset-card ${badge} ${open === id ? `ring-2 ${ring}` : ''}`}>
            <span aria-hidden className={`pointer-events-none absolute -right-5 -top-5 h-16 w-16 rounded-full blur-xl ${glow}`} />
            <span aria-hidden className="pointer-events-none absolute -bottom-8 -left-6 h-20 w-20 rounded-full border-[10px] border-white/10" />
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/20" />
            <span className="tile-float relative flex h-12 items-center justify-center" style={{ animationDelay: `${i * 0.6}s` }}>
              <Icon size={36} strokeWidth={1.9} className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.18)]" />
              {alert && <span className="absolute -right-1.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-300 ring-2 ring-white/80" />}
            </span>
            <span className="relative mt-3 text-[18px] font-extrabold leading-none tracking-tight tabular-nums drop-shadow-sm">{value}</span>
            <span className="relative mt-1.5 max-w-full truncate text-[11px] font-medium leading-none text-white/85">{label}</span>
            {fill !== undefined && (
              <span aria-hidden className="relative mt-2 h-1 w-3/5 overflow-hidden rounded-full bg-white/25">
                <span className="water-bar block h-full rounded-full bg-white" style={{ width: `${Math.round(fill * 100)}%` }} />
              </span>
            )}
            {sub && <span className="relative mt-1.5 max-w-full truncate rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold leading-none">{sub}</span>}
          </button>
        ))}
      </div>
    </section>
  );
};

export default HomeQuickTiles;
