import React, { useState } from 'react';
import { Award, ChevronDown, Lock } from 'lucide-react';
import type { Badge, levelFor } from '../services/insightsService';

// Level bar and badge collection, shown at the top of Insights.

interface Props { level: ReturnType<typeof levelFor>; badges: Badge[] }

const Achievements: React.FC<Props> = ({ level, badges }) => {
  const [showAll, setShowAll] = useState(false);
  const earned = badges.filter(b => b.earned);
  // Next badge in each group: the closest goal to aim for.
  const groups = [...new Set(badges.map(b => b.group))];
  const next = groups.map(g => badges.find(b => b.group === g && !b.earned)).filter((b): b is Badge => !!b && b.have > 0).sort((a, b) => b.progress - a.progress).slice(0, 3);
  const list = showAll ? badges : earned.slice(-8).reverse();

  return (
    <div className="surface overflow-hidden">
      <div className="relative bg-gradient-to-br from-indigo-600 via-primary-600 to-violet-600 p-5 text-white">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
            <span className="text-[10px] font-bold uppercase tracking-widest text-white/70">Level</span>
            <span className="text-2xl font-extrabold leading-none tabular-nums">{level.level}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold tracking-tight">{level.name}</p>
            <p className="text-xs font-medium text-white/75">{level.xp.toLocaleString()} XP · {(level.next - level.xp).toLocaleString()} to level {level.level + 1}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-200 transition-all duration-1000" style={{ width: `${Math.round(level.progress * 100)}%` }} />
            </div>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-white/70">Earn XP for habits (10), tasks (5), perfect days (25), water & steps goals (10) and focus time.</p>
      </div>

      <div className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-base font-semibold text-slate-900 dark:text-white"><Award size={17} className="text-amber-500" /> Badges</h3>
          <span className="text-xs font-semibold text-slate-400">{earned.length} of {badges.length}</span>
        </div>

        {next.length > 0 && (
          <div className="mb-4 space-y-2">
            {next.map(b => (
              <div key={b.id} className="flex items-center gap-3">
                <span className="text-xl grayscale-[60%]">{b.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between text-xs"><span className="font-semibold text-slate-700 dark:text-slate-200">Next: {b.title}</span><span className="tabular-nums text-slate-400">{b.have.toLocaleString()} / {b.need.toLocaleString()}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]"><div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.round(b.progress * 100)}%` }} /></div>
                </div>
              </div>
            ))}
          </div>
        )}

        {list.length === 0 ? (
          <p className="py-3 text-center text-sm text-slate-400">Finish your first habits to earn badges.</p>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {list.map(b => (
              <div key={b.id} title={`${b.title}: ${b.desc}`} className={`flex flex-col items-center rounded-xl p-2 text-center ${b.earned ? 'bg-amber-50 dark:bg-amber-500/10' : 'bg-slate-50 dark:bg-white/[0.03]'}`}>
                <span className={`relative text-2xl ${b.earned ? '' : 'opacity-30 grayscale'}`}>{b.emoji}{!b.earned && <Lock size={10} className="absolute -bottom-0.5 -right-1 text-slate-400" />}</span>
                <span className={`mt-1 line-clamp-2 text-[10px] font-semibold leading-tight ${b.earned ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400'}`}>{b.title}</span>
                <span className="text-[9px] text-slate-400">{b.desc}</span>
              </div>
            ))}
          </div>
        )}
        <button onClick={() => setShowAll(s => !s)} className="mt-3 flex w-full items-center justify-center gap-1 text-xs font-semibold text-primary dark:text-primary-400">
          {showAll ? 'Show earned only' : 'See all badges'} <ChevronDown size={14} className={showAll ? 'rotate-180' : ''} />
        </button>
      </div>
    </div>
  );
};

export default Achievements;
