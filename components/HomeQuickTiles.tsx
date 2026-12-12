import React from 'react';
import { getTrackerValues, getTrackerGoals } from '../services/storageService';

// One row of four square tiles on Today: weekly review, water, steps, mood.
// Review opens the weekly review; the others open the tracker panel below the row.

export type QuickTile = 'review' | 'water' | 'steps' | 'mood';
const MOOD = ['🙂', '😞', '😕', '😐', '🙂', '😄'];

interface Props { today: string; open: QuickTile | null; onTap: (t: QuickTile) => void; reviewLabel: string }

const HomeQuickTiles: React.FC<Props> = ({ today, open, onTap, reviewLabel }) => {
  const goals = getTrackerGoals();
  const water = getTrackerValues('water')[today] || 0;
  const steps = getTrackerValues('steps')[today] || 0;
  const mood = getTrackerValues('mood')[today] || 0;
  const fmtSteps = steps >= 1000 ? `${(steps / 1000).toFixed(steps >= 10000 ? 0 : 1)}k` : String(steps);

  const tiles: { id: QuickTile; icon: string; label: string; value: string; pct?: number; tint: string; ring: string }[] = [
    { id: 'review', icon: '🗓️', label: reviewLabel, value: 'Week', tint: 'from-violet-500 to-fuchsia-500', ring: 'ring-violet-400' },
    { id: 'water', icon: '💧', label: 'Water', value: `${water}/${goals.water}`, pct: water / goals.water, tint: 'from-sky-400 to-blue-500', ring: 'ring-sky-400' },
    { id: 'steps', icon: '👟', label: 'Steps', value: fmtSteps, pct: steps / goals.steps, tint: 'from-emerald-400 to-teal-500', ring: 'ring-emerald-400' },
    { id: 'mood', icon: mood ? MOOD[mood] : '😊', label: 'Mood', value: mood ? `${mood}/5` : 'Rate', tint: 'from-amber-400 to-orange-500', ring: 'ring-amber-400' },
  ];

  return (
    <div className="grid grid-cols-4 gap-2.5">
      {tiles.map(t => (
        <button key={t.id} onClick={() => onTap(t.id)} aria-pressed={open === t.id} aria-label={`${t.label}: ${t.value}`}
          className={`surface relative flex aspect-square flex-col items-center justify-center gap-1 overflow-hidden !rounded-2xl px-1.5 pb-3.5 pt-1.5 transition active:scale-95 ${open === t.id ? `ring-2 ${t.ring}` : ''}`}>
          <span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${t.tint} text-lg shadow-sm`}>{t.icon}</span>
          <span className="text-[11px] font-bold leading-none text-slate-900 dark:text-white tabular-nums">{t.value}</span>
          <span className="max-w-full truncate text-[10px] font-semibold leading-none text-slate-400">{t.label}</span>
          {t.pct !== undefined && (
            <span className="absolute inset-x-3 bottom-2 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
              <span className={`block h-full rounded-full bg-gradient-to-r ${t.tint}`} style={{ width: `${Math.min(100, Math.round(t.pct * 100))}%` }} />
            </span>
          )}
        </button>
      ))}
    </div>
  );
};

export default HomeQuickTiles;
