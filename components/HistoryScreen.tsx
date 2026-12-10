
import React from 'react';
import { DailyLog, Habit, HabitStatus } from '../types';
import { Check, SkipForward, CalendarDays } from 'lucide-react';
import { getLogs } from '../services/storageService';

interface HistoryScreenProps {
  habits: Habit[];
}

const formatHistoryDuration = (minutes: number) => {
    if (!minutes) return '';
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
    if (hrs > 0) return `${hrs}h`;
    return `${mins}m`;
};

const HistoryScreen: React.FC<HistoryScreenProps> = ({ habits }) => {
  const logs = getLogs().sort((a, b) => b.timestamp - a.timestamp);
  
  // Group logs by date
  const groupedLogs: Record<string, DailyLog[]> = {};
  logs.forEach(log => {
    if (!groupedLogs[log.date]) groupedLogs[log.date] = [];
    groupedLogs[log.date].push(log);
  });

  return (
    <div className="space-y-5 pb-24">
      <div className="px-1 pt-6">
        <h1 className="page-title">History</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Everything you've logged, day by day.</p>
      </div>

      {Object.keys(groupedLogs).length === 0 && (
          <div className="surface flex flex-col items-center px-6 py-14 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/[0.06]"><CalendarDays size={26} /></div>
              <p className="font-semibold text-slate-700 dark:text-slate-200">No activity yet</p>
              <p className="mt-1 text-sm text-slate-400">Complete a habit and it will show up here.</p>
          </div>
      )}

      {Object.entries(groupedLogs).map(([date, dayLogs]) => {
        const [y, m, d] = date.split('-').map(Number);
        const displayDate = new Date(y, m - 1, d);
        const doneCount = dayLogs.filter(l => l.status === HabitStatus.COMPLETED).length;

        return (
        <section key={date} className="surface overflow-hidden">
          <header className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-3 dark:border-white/[0.06] dark:bg-white/[0.02]">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {displayDate.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
            </h3>
            <span className="text-xs font-medium text-slate-400">{doneCount} done</span>
          </header>
          <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {dayLogs.map((log, idx) => {
              const habit = habits.find(h => h.id === log.habitId);
              const done = log.status === HabitStatus.COMPLETED;
              return (
                <li key={`${date}-${idx}-${log.id || 'std'}`} className="flex items-center gap-3 px-4 py-3">
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${done ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-slate-100 text-slate-400 dark:bg-white/[0.06]'}`}>
                    {done ? <Check size={15} strokeWidth={3} /> : <SkipForward size={14} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{habit?.title || 'Deleted habit'}</p>
                    {log.value && log.value > 0 ? (
                      <p className="text-xs font-medium text-primary dark:text-primary-400">{formatHistoryDuration(log.value)}</p>
                    ) : (
                      <p className="text-xs text-slate-400">{done ? 'Completed' : 'Skipped'}</p>
                    )}
                  </div>
                  <span className="text-xs tabular-nums text-slate-400">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )})}
    </div>
  );
};

export default HistoryScreen;
