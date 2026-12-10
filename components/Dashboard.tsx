
import React, { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import { Habit, HabitStatus, CategoryDef } from '../types';
import { getLogs, getLocalDate, getCategoryKind, getHabitStreak, getOverallStreak, getBestStreak } from '../services/storageService';

interface DashboardProps {
  habits: Habit[];
  categories: CategoryDef[];
}

const formatHours = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

const formatMinutes = (minutes: number) => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};

const Dashboard: React.FC<DashboardProps> = ({ habits, categories }) => {
  const logs = useMemo(() => getLogs(), []);
  const overallStreak = useMemo(() => getOverallStreak(logs), [logs]);
  const bestStreak = useMemo(() => getBestStreak(logs), [logs]);
  const habitStreaks = useMemo(
    () => habits.map(h => ({ habit: h, streak: getHabitStreak(h, logs) })).filter(x => x.streak > 0).sort((a, b) => b.streak - a.streak).slice(0, 5),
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
            data.push({ name: h.title.split(' ')[0], value: totalValue, fill: '#ec4899' }); // Pink
        }
    });

    // Process Sleep
    if (sleepHabit) {
        const habitLogs = todayLogs.filter(l => l.habitId === sleepHabit.id && l.status === HabitStatus.COMPLETED);
        const totalValue = habitLogs.reduce((sum, l) => sum + (l.value || 0), 0);
        if (totalValue > 0) {
            // Sleep is stored in minutes; show it in hours to match the label.
            data.push({ name: 'Sleep (hrs)', value: formatHours(totalValue), fill: '#6366f1' }); // Indigo
        }
    }

    return data;
  }, [todayLogs, habits, categories]);

  const pieData = [
    { name: 'Completed', value: distinctCompleted, color: '#22c55e' },
    { name: 'Skipped', value: distinctSkipped, color: '#9ca3af' },
    { name: 'Remaining', value: Math.max(0, activeHabitsCount - distinctCompleted - distinctSkipped), color: '#1e293b' }
  ];

  return (
    <div className="space-y-6 pb-20">
      {/* Overview Cards */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white dark:bg-card p-4 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800">
          <p className="text-gray-500 text-sm font-medium">Daily Completion</p>
          <div className="flex items-end gap-2 mt-1">
            <span className="text-3xl font-bold text-primary">{progress}%</span>
            {distinctSkipped > 0 && <span className="text-xs text-gray-400 mb-1">({distinctSkipped} skipped)</span>}
          </div>
        </div>
        <div className="bg-white dark:bg-card p-4 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800">
          <p className="text-gray-500 text-sm font-medium">Streak</p>
          <div className="flex items-end gap-2 mt-1">
            <span className="text-3xl font-bold text-success">{overallStreak}</span>
            <span className="text-sm text-gray-400 mb-1">day{overallStreak === 1 ? '' : 's'}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Best: {bestStreak} day{bestStreak === 1 ? '' : 's'}</p>
        </div>
      </div>

      {habitStreaks.length > 0 && (
        <div className="bg-white dark:bg-card p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800">
          <h3 className="font-semibold text-lg mb-3 text-gray-900 dark:text-white">Habit Streaks</h3>
          <div className="space-y-2">
            {habitStreaks.map(({ habit, streak }) => (
              <div key={habit.id} className="flex items-center justify-between text-sm">
                <span className="font-medium text-gray-700 dark:text-gray-200">{habit.title}</span>
                <span className="font-bold text-orange-500">🔥 {streak} day{streak === 1 ? '' : 's'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Time Spent Chart (New) */}
      {durationData.length > 0 && (
          <div className="bg-white dark:bg-card p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800">
            <h3 className="font-semibold text-lg mb-4 text-gray-900 dark:text-white">Time Spent Today</h3>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={durationData} layout="vertical">
                  <XAxis type="number" hide />
                  <YAxis dataKey="name" type="category" width={80} tick={{fill: '#94a3b8', fontSize: 12}} />
                  <Tooltip 
                    cursor={{fill: 'transparent'}}
                    contentStyle={{ borderRadius: '8px', border: 'none', background: '#1e293b', color: '#fff' }}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>
                    {durationData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-center text-gray-400 mt-2">Study in Mins / Sleep in Hours</p>
          </div>
      )}

      {/* Pie Chart */}
      <div className="bg-white dark:bg-card p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800">
        <h3 className="font-semibold text-lg mb-4 text-gray-900 dark:text-white">Today's Breakdown</h3>
        <div className="h-48 w-full flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                innerRadius={60}
                outerRadius={80}
                paddingAngle={5}
                dataKey="value"
                stroke="none"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="flex justify-center gap-4 text-sm mt-2">
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-success"></div> Done</div>
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-gray-400"></div> Skipped</div>
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-slate-800"></div> To Do</div>
        </div>
      </div>
      
      {/* Logs Table */}
      <div className="bg-white dark:bg-card p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800">
          <h3 className="font-semibold text-lg mb-4 text-gray-900 dark:text-white">Recent Activity</h3>
          <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                  <thead className="text-xs text-gray-500 uppercase bg-gray-50 dark:bg-gray-800">
                      <tr>
                          <th className="px-3 py-2">Time</th>
                          <th className="px-3 py-2">Item</th>
                          <th className="px-3 py-2">Status</th>
                      </tr>
                  </thead>
                  <tbody>
                      {todayLogs.filter(l => [HabitStatus.COMPLETED, HabitStatus.SKIPPED].includes(l.status)).sort((a,b) => b.timestamp - a.timestamp).slice(0, 5).map((log, i) => {
                          const habit = habits.find(h => h.id === log.habitId);
                          return (
                              <tr key={i} className="border-b dark:border-gray-700">
                                  <td className="px-3 py-2 text-gray-500">{new Date(log.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</td>
                                  <td className="px-3 py-2 font-medium dark:text-white">
                                    {habit?.title || 'Unknown'}
                                    {log.value ? <span className="text-gray-400 ml-2 text-xs">({formatMinutes(log.value)})</span> : null}
                                  </td>
                                  <td className="px-3 py-2">
                                      <span className={`px-2 py-0.5 rounded text-xs ${log.status === HabitStatus.COMPLETED ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>
                                          {log.status}
                                      </span>
                                  </td>
                              </tr>
                          );
                      })}
                  </tbody>
              </table>
              {todayLogs.length === 0 && <p className="text-center text-gray-400 py-4">No activity yet today.</p>}
          </div>
      </div>
    </div>
  );
};

export default Dashboard;
