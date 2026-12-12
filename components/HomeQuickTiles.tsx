import React from 'react';
import { CalendarDays, Droplet, Footprints, Smile, Frown, Meh, Laugh, LucideIcon } from 'lucide-react';
import { getTrackerValues, getTrackerGoals } from '../services/storageService';

// "Daily summary" card on Today: four tiles for weekly review, water, steps, mood.
// Review opens the weekly review; the others open the tracker panel below the card.

export type QuickTile = 'review' | 'water' | 'steps' | 'mood';
const MOOD_ICON: LucideIcon[] = [Smile, Frown, Frown, Meh, Smile, Laugh];

interface Props { today: string; open: QuickTile | null; onTap: (t: QuickTile) => void; reviewLabel: string }

interface Tile { id: QuickTile; Icon: LucideIcon; label: string; value: string; pct?: number; badge: string; bar: string; ring: string }

const HomeQuickTiles: React.FC<Props> = ({ today, open, onTap, reviewLabel }) => {
  const goals = getTrackerGoals();
  const water = getTrackerValues('water')[today] || 0;
  const steps = getTrackerValues('steps')[today] || 0;
  const mood = getTrackerValues('mood')[today] || 0;
  const fmtSteps = steps >= 1000 ? `${(steps / 1000).toFixed(steps >= 10000 ? 0 : 1)}k` : String(steps);

  const tiles: Tile[] = [
    { id: 'review', Icon: CalendarDays, label: reviewLabel, value: 'Week',
      badge: 'bg-violet-100/70 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300', bar: 'bg-violet-500', ring: 'ring-violet-300 dark:ring-violet-500/50' },
    { id: 'water', Icon: Droplet, label: 'Water', value: `${water}/${goals.water}`, pct: water / goals.water,
      badge: 'bg-sky-100/70 text-sky-500 dark:bg-sky-500/15 dark:text-sky-300', bar: 'bg-sky-500', ring: 'ring-sky-300 dark:ring-sky-500/50' },
    { id: 'steps', Icon: Footprints, label: 'Steps', value: fmtSteps, pct: steps / goals.steps,
      badge: 'bg-emerald-100/70 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300', bar: 'bg-emerald-500', ring: 'ring-emerald-300 dark:ring-emerald-500/50' },
    { id: 'mood', Icon: MOOD_ICON[mood] || Smile, label: 'Mood', value: mood ? `${mood}/5` : 'Rate',
      badge: 'bg-orange-100/70 text-orange-500 dark:bg-orange-500/15 dark:text-orange-300', bar: 'bg-orange-500', ring: 'ring-orange-300 dark:ring-orange-500/50' },
  ];

  return (
    <section className="surface px-4 pb-4 pt-4">
      <h2 className="text-[15px] font-bold leading-tight text-slate-900 dark:text-white">Daily summary</h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Today's metrics</p>
      <div className="mt-3.5 grid grid-cols-4 gap-2">
        {tiles.map(({ id, Icon, label, value, pct, badge, bar, ring }) => (
          <button key={id} onClick={() => onTap(id)} aria-pressed={open === id} aria-label={`${label}: ${value}`}
            className={`relative flex flex-col items-center overflow-hidden rounded-2xl border border-slate-200/80 bg-white px-1 pb-3 pt-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition active:scale-95 dark:border-white/[0.07] dark:bg-white/[0.03] ${open === id ? `ring-2 ${ring}` : ''}`}>
            <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${badge}`}>
              <Icon size={22} strokeWidth={1.75} />
            </span>
            <span className="mt-2.5 text-[15px] font-bold leading-none tracking-tight text-slate-900 tabular-nums dark:text-white">{value}</span>
            <span className="mt-1 max-w-full truncate text-[11px] leading-none text-slate-500 dark:text-slate-400">{label}</span>
            {pct !== undefined && pct > 0 && (
              <span className="absolute inset-x-0 bottom-0 h-[3px] bg-slate-100 dark:bg-white/[0.05]">
                <span className={`block h-full ${bar}`} style={{ width: `${Math.min(100, Math.round(pct * 100))}%` }} />
              </span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
};

export default HomeQuickTiles;
