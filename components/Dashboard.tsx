
import React, { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, CartesianGrid } from 'recharts';
import { Target, Flame, Trophy, CheckCircle2, CalendarCheck, ChevronRight, Lightbulb } from 'lucide-react';
import { Habit, HabitStatus, CategoryDef } from '../types';
import { AchievementInput, computeAchievements, findPatterns } from '../services/insightsService';
import Achievements from './Achievements';
import { getLogs, getLocalDate, getCategoryKind, getHabitStreak, getOverallStreak, getBestStreak, isMedicineHabit } from '../services/storageService';

interface DashboardProps {
  habits: Habit[];
  categories: CategoryDef[];
  input: AchievementInput;
  onOpenReview: () => void;
}

const formatHours = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

const formatMinutes = (minutes: number) => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};

const Dashboard: React.FC<DashboardProps> = ({ habits, categories, input, onOpenReview }) => {
  const ach = useMemo(() => computeAchievements(input), [input]);
  const sleepIds = useMemo(() => habits.filter(h => getCategoryKind(h.category, categories) === 'sleep').map(h => h.id), [habits, categories]);
  const pat = useMemo(() => findPatterns({ ...input, sleepIds }), [input, sleepIds]);
  const logs = useMemo(() => getLogs(), []);
  // Streaks are for regular habits; medicines are tracked by doses taken.
  const regularLogs = useMemo(() => {
    const ids = new Set(habits.filter(h => !isMedicineHabit(h)).map(h => h.id));
    return logs.filter(l => ids.has(l.habitId));
  }, [logs, habits]);
  const overallStreak = useMemo(() => getOverallStreak(regularLogs), [regularLogs]);
  const bestStreak = useMemo(() => getBestStreak(regularLogs), [regularLogs]);
  const habitStreaks = useMemo(
    () => habits.filter(h => !isMedicineHabit(h)).map(h => ({ habit: h, streak: getHabitStreak(h, logs) })).filter(x => x.streak > 0).sort((a, b) => b.streak - a.streak).slice(0, 5),
    [habits, logs]
  );
  
  // Calculate today's stats using Local Date instead of UTC
  const todayStr = getLocalDate();
  const todayLogs = logs.filter(l => l.date === todayStr);
  // Only habits scheduled for today, matching the Home screen.
  const todayIndex = new Date().getDay();
  const activeHabitsCount = habits.filter(h => h.enabled !== false && (!h.frequency || h.frequency.length === 0 || h.frequency.includes(todayIndex))).length;
  
  // Count distinct completed habits (ignoring multiple session logs)
  const distinctCompleted = new Set(todayLogs.filter(l => l.status === HabitStatus.COMPLETED).map(l => l.habitId)).size;
  const distinctSkipped = new Set(todayLogs.filter(l => l.status === HabitStatus.SKIPPED).map(l => l.habitId)).size;

  const effectiveTotal = Math.max(0, activeHabitsCount - distinctSkipped);
  const progress = effectiveTotal > 0 
    ? Math.round((distinctCompleted / effectiveTotal) * 100) 
    : 0;

  // Weekly Habit Consistency Data
  const weeklyData = useMemo(() => {
    const data = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      
      // Count distinct completed habits per day
      const dayLogs = logs.filter(l => l.date === dateStr && l.status === HabitStatus.COMPLETED);
      const distinctCount = new Set(dayLogs.map(l => l.habitId)).size;
      
      data.push({
        name: d.toLocaleDateString('en-US', { weekday: 'short' }),
        completed: distinctCount
      });
    }
    return data;
  }, [logs]);

  // Subject/Sleep Duration Analysis (Today)
  const durationData = useMemo(() => {
    const educationHabits = habits.filter(h => getCategoryKind(h.category, categories) === 'duration');
    const sleepHabit = habits.find(h => getCategoryKind(h.category, categories) === 'sleep');

    const data: { name: string; value: number; fill: string }[] = [];

    // Process Education - Sum up values
    educationHabits.forEach(h => {
        const habitLogs = todayLogs.filter(l => l.habitId === h.id && l.status === HabitStatus.COMPLETED);
        const totalValue = habitLogs.reduce((sum, l) => sum + (l.value || 0), 0);
        
        if (totalValue > 0) {
            data.push({ name: h.title.split(' ')[0], value: totalValue, fill: '#8b5cf6' });
        }
    });

    // Process Sleep
    if (sleepHabit) {
        const habitLogs = todayLogs.filter(l => l.habitId === sleepHabit.id && l.status === HabitStatus.COMPLETED);
        const totalValue = habitLogs.reduce((sum, l) => sum + (l.value || 0), 0);
        if (totalValue > 0) {
            // Sleep is stored in minutes; show it in hours to match the label.
            data.push({ name: 'Sleep (hrs)', value: formatHours(totalValue), fill: '#4f46e5' });
        }
    }

    return data;
  }, [todayLogs, habits, categories]);

  const pieData = [
    { name: 'Completed', value: distinctCompleted, color: '#10b981' },
    { name: 'Skipped', value: distinctSkipped, color: '#94a3b8' },
    { name: 'Remaining', value: Math.max(0, activeHabitsCount - distinctCompleted - distinctSkipped), color: 'rgba(148,163,184,0.25)' }
  ];

  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const axisColor = isDark ? '#64748b' : '#94a3b8';
  const tooltipStyle = { borderRadius: 12, border: 'none', background: '#0f172a', color: '#fff', fontSize: 12, boxShadow: '0 10px 30px -10px rgba(0,0,0,0.4)' };
  const weekTotal = weeklyData.reduce((s, d) => s + d.completed, 0);
  const recent = todayLogs.filter(l => [HabitStatus.COMPLETED, HabitStatus.SKIPPED].includes(l.status)).sort((a, b) => b.timestamp - a.timestamp).slice(0, 6);

  const kpis = [
    { label: 'Today', value: `${progress}%`, sub: distinctSkipped > 0 ? `${distinctSkipped} skipped` : `${distinctCompleted} of ${effectiveTotal} done`, icon: Target, tint: 'from-primary-600 to-secondary' },
    { label: 'Current streak', value: `${overallStreak}`, sub: overallStreak === 1 ? 'day' : 'days', icon: Flame, tint: 'from-orange-500 to-amber-400' },
    { label: 'Best streak', value: `${bestStreak}`, sub: bestStreak === 1 ? 'day' : 'days', icon: Trophy, tint: 'from-amber-500 to-yellow-400' },
    { label: 'This week', value: `${weekTotal}`, sub: 'habits done', icon: CheckCircle2, tint: 'from-emerald-500 to-teal-400' },
  ];

  return (
    <div className="space-y-5 pb-20">
      <div className="px-1 pt-6">
        <h1 className="page-title">Insights</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">How your routine is going.</p>
      </div>

      <Achievements level={ach.level} badges={ach.badges} />

      <button onClick={onOpenReview} className="surface flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50 active:scale-[0.99] dark:hover:bg-white/[0.03]">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white"><CalendarCheck size={18} /></div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">Weekly review</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Habits, medicines and tasks for the week, and a plan for the next one</p>
        </div>
        <ChevronRight size={18} className="text-slate-400" />
      </button>

      <div className="grid grid-cols-2 gap-3">
        {kpis.map(({ label, value, sub, icon: Icon, tint }) => (
          <div key={label} className="surface p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
              <div className={`flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br ${tint} text-white`}><Icon size={14} /></div>
            </div>
            <p className="mt-3 text-[28px] font-bold leading-none tracking-tight text-slate-900 dark:text-white tabular-nums">{value}</p>
            <p className="mt-1.5 text-xs text-slate-400">{sub}</p>
          </div>
        ))}
      </div>

      <div className="surface p-5">
        <div className="mb-4 flex items-baseline justify-between">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Last 7 days</h3>
          <span className="text-xs text-slate-400">habits completed</span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyData} margin={{ top: 4, right: 0, left: -28, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9'} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: axisColor, fontSize: 11 }} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: axisColor, fontSize: 11 }} />
              <Tooltip cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(79,70,229,0.06)' }} contentStyle={tooltipStyle} itemStyle={{ color: '#fff' }} />
              <Bar dataKey="completed" name="Completed" radius={[6, 6, 0, 0]} maxBarSize={28}>
                {weeklyData.map((_, i) => <Cell key={i} fill={i === weeklyData.length - 1 ? '#4f46e5' : (isDark ? '#3730a3' : '#c7d2fe')} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {habitStreaks.length > 0 && (
        <div className="surface p-5">
          <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">Top streaks</h3>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {habitStreaks.map(({ habit, streak }) => (
              <div key={habit.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-200">{habit.title}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">
                  <Flame size={12} /> {streak} day{streak === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="surface p-5">
        <h3 className="flex items-center gap-1.5 text-base font-semibold text-slate-900 dark:text-white"><Lightbulb size={17} className="text-amber-500" /> Your patterns</h3>
        <p className="mb-3 text-xs text-slate-400">From the last 8 weeks: best days and times, and how sleep, mood, water and steps go with your habits.</p>
        {pat.patterns.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">Keep logging for a week or two. Rate your mood and log sleep on Today, and patterns show up here.</p>
        ) : (
          <ul className="space-y-2">
            {pat.patterns.map(p => (
              <li key={p.id} className={`flex gap-3 rounded-xl p-3 ${p.tone === 'good' ? 'bg-emerald-50/70 dark:bg-emerald-500/[0.07]' : p.tone === 'warn' ? 'bg-amber-50/70 dark:bg-amber-500/[0.07]' : 'bg-slate-50 dark:bg-white/[0.03]'}`}>
                <span className="text-xl leading-none">{p.emoji}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{p.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {pat.weekdays.some(w => w.pct !== null) && (
          <>
            <p className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Done by weekday</p>
            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pat.weekdays.map(w => ({ ...w, pct: w.pct ?? 0 }))} margin={{ top: 4, right: 0, left: -28, bottom: 0 }}>
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: axisColor, fontSize: 11 }} />
                  <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickLine={false} axisLine={false} tick={{ fill: axisColor, fontSize: 11 }} />
                  <Tooltip cursor={{ fill: 'transparent' }} contentStyle={tooltipStyle} itemStyle={{ color: '#fff' }} formatter={(v: number) => [`${v}%`, 'Done']} />
                  <Bar dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={26}>
                    {pat.weekdays.map((w, i) => { const top = Math.max(...pat.weekdays.map(x => x.pct ?? 0)); return <Cell key={i} fill={w.pct === top && top > 0 ? '#10b981' : (isDark ? '#3730a3' : '#c7d2fe')} />; })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="surface p-5">
          <h3 className="mb-2 text-base font-semibold text-slate-900 dark:text-white">Today's breakdown</h3>
          <div className="relative h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} innerRadius={56} outerRadius={74} paddingAngle={3} cornerRadius={6} dataKey="value" stroke="none">
                  {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{distinctCompleted}</span>
              <span className="text-[11px] font-medium text-slate-400">done</span>
            </div>
          </div>
          <div className="mt-2 flex justify-center gap-4 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Done</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Skipped</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300/60 dark:bg-slate-600" /> To do</span>
          </div>
        </div>

        {durationData.length > 0 && (
          <div className="surface p-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Time spent today</h3>
            <p className="mb-2 text-xs text-slate-400">Study in minutes · sleep in hours</p>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={durationData} layout="vertical" margin={{ left: 0, right: 8 }}>
                  <XAxis type="number" hide />
                  <YAxis dataKey="name" type="category" width={84} tickLine={false} axisLine={false} tick={{ fill: axisColor, fontSize: 11 }} />
                  <Tooltip cursor={{ fill: 'transparent' }} contentStyle={tooltipStyle} itemStyle={{ color: '#fff' }} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={18}>
                    {durationData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.fill} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      <div className="surface p-5">
        <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">Recent activity</h3>
        {recent.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">No activity yet today.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {recent.map((log, i) => {
              const habit = habits.find(h => h.id === log.habitId);
              const done = log.status === HabitStatus.COMPLETED;
              return (
                <li key={i} className="flex items-center gap-3 py-2.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${done ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                      {habit?.title || 'Deleted habit'}
                      {log.value ? <span className="ml-1.5 text-xs font-normal text-slate-400">{formatMinutes(log.value)}</span> : null}
                    </p>
                  </div>
                  <span className="text-xs tabular-nums text-slate-400">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${done ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400'}`}>
                    {done ? 'Done' : 'Skipped'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
