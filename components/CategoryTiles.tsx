import React from 'react';
import { ChevronRight } from 'lucide-react';
import { getHabitIcon } from './HabitCard';

export interface CategorySummary {
  name: string;
  total: number;
  done: number;
  skipped: number;
  missed: number;
  next?: { title: string; time: string };
}

interface CategoryTilesProps {
  items: CategorySummary[];
  onOpen: (name: string) => void;
}

// Home when today's habits span several categories: one tile per category.
// Tapping a tile opens that category's list for today.
const CategoryTiles: React.FC<CategoryTilesProps> = ({ items, onOpen }) => (
  <div className="grid grid-cols-2 gap-3">
    {items.map((c, i) => {
      const counted = c.total - c.skipped;
      const pct = counted > 0 ? Math.round((c.done / counted) * 100) : 100;
      const allDone = c.done > 0 && c.done + c.skipped === c.total;
      return (
        <button
          key={c.name}
          onClick={() => onOpen(c.name)}
          aria-label={`Open ${c.name}`}
          className={`row-in surface group relative flex min-h-[156px] flex-col p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(15,23,42,0.18)] active:scale-[0.98] ${allDone ? '!border-emerald-200 !bg-emerald-50/60 dark:!border-emerald-500/25 dark:!bg-emerald-500/[0.07]' : ''}`}
          style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
        >
          <div className="flex items-start justify-between">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${allDone ? 'bg-emerald-100 dark:bg-emerald-500/15' : 'bg-slate-100 dark:bg-white/[0.06]'}`}>
              {getHabitIcon('', c.name)}
            </div>
            <ChevronRight size={18} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500 dark:text-slate-600" />
          </div>
          <p className="mt-3 text-[15px] font-semibold leading-tight text-slate-900 dark:text-white">{c.name}</p>
          <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {allDone ? 'All done' : `${c.done} of ${c.total} done`}
          </p>
          <div className="mt-auto pt-3">
            {c.missed > 0 ? (
              <p className="mb-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">{c.missed} missed</p>
            ) : c.next ? (
              <p className="mb-1.5 truncate text-[11px] font-medium text-slate-400">Next {c.next.time} · {c.next.title}</p>
            ) : (
              <p className="mb-1.5 text-[11px] font-medium text-slate-400">&nbsp;</p>
            )}
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
              <div className={`h-full rounded-full transition-all duration-700 ${allDone ? 'bg-emerald-500' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        </button>
      );
    })}
  </div>
);

export default CategoryTiles;
