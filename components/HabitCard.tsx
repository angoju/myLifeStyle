
import React, { useState } from 'react';
import {
  Check, SkipForward, X,
  Droplet, Pill, Nut, Utensils, Coffee, Sprout, Sun, Moon, Dumbbell, Zap,
  Atom, Calculator, FlaskConical, BookOpen, Plus, RotateCcw, Edit2, Trash2, Flame
} from 'lucide-react';
import { Habit, HabitStatus, DailyLog, Category, CategoryKind } from '../types';
import { CATEGORY_COLORS } from '../constants';

interface HabitCardProps {
  habit: Habit;
  kind?: CategoryKind;
  streak?: number;
  status?: HabitStatus;
  logs?: DailyLog[];
  loggedValue?: number;
  onAction: (id: string, status: HabitStatus, value?: number) => void;
  onUpdateLog?: (logId: string, newValue: number) => void;
  onDeleteLog?: (habitId: string, logId: string) => void;
}

// Simple hash for consistent custom colors
const getCustomColor = (str: string) => {
    const colors = [
        'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400',
        'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
        'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400',
        'bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-400'
    ];
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
};

export const getCategoryColor = (cat: string) => {
    // Check known categories first (loose match)
    if (Object.values(Category).includes(cat as any)) {
        return CATEGORY_COLORS[cat as Category] || CATEGORY_COLORS[Category.WORK];
    }
    return getCustomColor(cat);
};

export const getHabitIcon = (title: string, category: string, kind: CategoryKind = 'simple') => {
  const t = title.toLowerCase();
  const c = category.toLowerCase();
  if (kind === 'sleep') return <Moon className="text-violet-500" size={20} />;

  if (t.includes('shilajit')) return <Droplet className="text-indigo-600 dark:text-indigo-400" size={20} />;
  if (t.includes('garlic')) return <Sprout className="text-green-600 dark:text-green-400" size={20} />;
  if (t.includes('nut') || t.includes('almond')) return <Nut className="text-amber-700 dark:text-amber-500" size={20} />;
  if (t.includes('ashwagandha')) return <Pill className="text-purple-600 dark:text-purple-400" size={20} />;
  if (t.includes('ginger') || t.includes('pepper') || t.includes('tea')) return <Coffee className="text-orange-700 dark:text-orange-500" size={20} />;
  if (t.includes('food') || t.includes('dinner') || t.includes('breakfast')) return <Utensils className="text-red-500 dark:text-red-400" size={20} />;
  
  if (c.includes('physics') || t.includes('physics')) return <Atom className="text-pink-500" size={20} />;
  if (c.includes('math') || t.includes('math')) return <Calculator className="text-pink-500" size={20} />;
  if (c.includes('chem') || t.includes('chem')) return <FlaskConical className="text-pink-500" size={20} />;

  if (c.includes('morning')) return <Sun className="text-orange-500" size={20} />;
  if (c.includes('medicine') || t.includes('tablet') || t.includes('medicine')) return <Pill className="text-rose-500" size={20} />;
  if (c.includes('supplements')) return <Pill className="text-emerald-500" size={20} />;
  if (c.includes('diet')) return <Utensils className="text-blue-500" size={20} />;
  if (c.includes('fitness')) return <Dumbbell className="text-cyan-500" size={20} />;
  if (c.includes('education') || kind === 'duration') return <BookOpen className="text-pink-500" size={20} />;
  if (c.includes('sleep')) return <Moon className="text-violet-500" size={20} />;
  
  return <Zap className="text-gray-400" size={20} />;
};

export const formatDuration = (minutes: number) => {
    if (!minutes) return '0 min';
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hrs > 0 && mins > 0) return `${hrs} hr ${mins} min`;
    if (hrs > 0) return `${hrs} hr`;
    return `${mins} min`;
};

const HabitCard: React.FC<HabitCardProps> = ({ habit, kind = 'simple' as CategoryKind, streak = 0, status, loggedValue, logs = [], onAction, onUpdateLog, onDeleteLog }) => {
  const [inputValue, setInputValue] = useState<string>('');
  const [sleepHrs, setSleepHrs] = useState<string>('');
  const [sleepMins, setSleepMins] = useState<string>('');
  const [showInput, setShowInput] = useState(false);
  const [showLogList, setShowLogList] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);

  const isCompleted = status === HabitStatus.COMPLETED;
  const isSkipped = status === HabitStatus.SKIPPED;
  const requiresValue = kind !== 'simple';
  const isSleep = kind === 'sleep';

  const validateValue = (hrsStr: string, minsStr: string, isSleepType: boolean): number | null => {
      if (isSleepType) {
          const hrs = parseInt(hrsStr || '0', 10);
          const mins = parseInt(minsStr || '0', 10);
          if (isNaN(hrs) || isNaN(mins) || hrs < 0 || mins < 0 || mins >= 60) {
              alert("Invalid time"); return null;
          }
          const total = (hrs * 60) + mins;
          if (total > 720) { alert("Max 12 hours"); return null; }
          if (total === 0) return null;
          return total;
      } else {
          const val = parseInt(minsStr, 10);
          if (isNaN(val) || val <= 0 || val > 600) {
              alert("Enter valid minutes (1-600)"); return null;
          }
          return val;
      }
  };

  const handleComplete = () => {
    if (!requiresValue) {
        onAction(habit.id, HabitStatus.COMPLETED);
        return;
    }
    if (!showInput) {
        setShowInput(true);
        setEditingLogId(null);
        return;
    }
    const val = validateValue(sleepHrs, isSleep ? sleepMins : inputValue, isSleep);
    if (val !== null) {
        onAction(habit.id, HabitStatus.COMPLETED, val);
        setInputValue(''); setSleepHrs(''); setSleepMins(''); setShowInput(false);
    }
  };

  const handleSaveEdit = (logId: string) => {
      if (!onUpdateLog) return;
      const val = validateValue(sleepHrs, isSleep ? sleepMins : inputValue, isSleep);
      if (val !== null) {
          onUpdateLog(logId, val);
          setEditingLogId(null);
          setInputValue(''); setSleepHrs(''); setSleepMins('');
      }
  };

  const startEditingLog = (log: DailyLog) => {
      setEditingLogId(log.id!);
      if (isSleep) {
          const hrs = Math.floor((log.value || 0) / 60);
          const mins = (log.value || 0) % 60;
          setSleepHrs(hrs.toString()); setSleepMins(mins.toString());
      } else {
          setInputValue((log.value || 0).toString());
      }
  };

  const tone = isCompleted
    ? 'border-emerald-200/80 bg-emerald-50/60 dark:border-emerald-500/20 dark:bg-emerald-500/[0.07]'
    : isSkipped
      ? 'border-slate-200/70 bg-slate-100/70 dark:border-white/[0.04] dark:bg-white/[0.02]'
      : 'border-slate-200/70 bg-white hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(15,23,42,0.18)] dark:border-white/[0.06] dark:bg-card';

  const smallInput = 'w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-center text-xs font-semibold text-slate-900 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary/15 dark:border-white/10 dark:bg-white/[0.06] dark:text-white';

  return (
    <div className={`group relative flex h-full min-h-[172px] flex-col overflow-hidden rounded-2xl border p-3.5 shadow-soft transition-all duration-300 ${tone}`}>
      {!showLogList && (
          <>
            <div className="flex items-start justify-between mb-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${isCompleted ? 'bg-emerald-100 dark:bg-emerald-500/15' : 'bg-slate-100 dark:bg-white/[0.06]'} ${isSkipped ? 'opacity-50' : ''}`}>
                  {getHabitIcon(habit.title, habit.category, kind)}
                </div>
                {isCompleted ? (
                    <div className="flex flex-col items-end gap-1">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm shadow-emerald-500/40"><Check size={13} strokeWidth={3.5} /></div>
                        {requiresValue && loggedValue && loggedValue > 0 && (
                            <button onClick={() => setShowLogList(true)} className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300">
                                {formatDuration(loggedValue)} <Edit2 size={9} />
                            </button>
                        )}
                    </div>
                ) : isSkipped ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:bg-white/[0.06] dark:text-slate-400"><SkipForward size={10} /> Skipped</span>
                ) : (
                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold tabular-nums text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">{habit.time}</span>
                )}
            </div>

            <div className={`flex-1 mb-3 ${isSkipped ? 'opacity-60' : ''}`}>
                <span className={`mb-1.5 inline-block rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${getCategoryColor(habit.category)}`}>
                    {habit.category}
                </span>
                <h3 className={`text-[15px] font-semibold leading-snug text-slate-900 dark:text-white ${isSkipped ? 'line-through decoration-slate-400' : ''}`}>{habit.title}</h3>
                {streak > 0 && (
                    <span title={`${streak}-day streak`} className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-orange-500">
                        <Flame size={12} strokeWidth={2.5} /> {streak} day{streak === 1 ? '' : 's'}
                    </span>
                )}
            </div>

            <div className="mt-auto">
                {showInput ? (
                    <div className="animate-in slide-in-from-bottom-2 fade-in">
                        {isSleep ? (
                            <div className="mb-2 flex gap-1.5">
                                <input type="number" value={sleepHrs} onChange={(e) => setSleepHrs(e.target.value)} placeholder="Hr" className={smallInput} />
                                <input type="number" value={sleepMins} onChange={(e) => setSleepMins(e.target.value)} placeholder="Min" className={smallInput} />
                            </div>
                        ) : (
                            <input type="number" value={inputValue} onChange={(e) => setInputValue(e.target.value)} placeholder="Mins" autoFocus className={`${smallInput} mb-2`} />
                        )}
                        <div className="flex gap-1.5">
                            <button onClick={() => setShowInput(false)} aria-label="Cancel" className="flex-1 rounded-lg bg-slate-100 py-2 text-slate-500 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-300"><X size={14} className="mx-auto"/></button>
                            <button onClick={handleComplete} aria-label="Save" className="flex-1 rounded-lg bg-primary py-2 text-white hover:bg-primary-700"><Check size={14} className="mx-auto"/></button>
                        </div>
                    </div>
                ) : (
                    <div className="flex gap-1.5">
                        {(!isCompleted || requiresValue) && !isSkipped && (
                            <button onClick={handleComplete} className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold text-white shadow-sm transition active:scale-95 ${requiresValue && isCompleted ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-primary hover:bg-primary-700'}`}>
                                {requiresValue && isCompleted ? <><Plus size={13} /> Add</> : requiresValue ? (isSleep ? 'Log sleep' : 'Log time') : <><Check size={13} strokeWidth={3} /> Done</>}
                            </button>
                        )}
                        {!isCompleted && !isSkipped && (
                            <button onClick={() => onAction(habit.id, HabitStatus.SKIPPED)} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-400 dark:hover:bg-white/10">
                                Skip
                            </button>
                        )}
                        {(isCompleted || isSkipped) && !requiresValue && (
                            <button onClick={() => onAction(habit.id, HabitStatus.PENDING)} className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-white/70 py-2 text-xs font-semibold text-slate-500 ring-1 ring-slate-200 transition hover:bg-white dark:bg-white/[0.04] dark:text-slate-400 dark:ring-white/10"><RotateCcw size={12} /> Undo</button>
                        )}
                    </div>
                )}
            </div>
          </>
      )}

      {showLogList && (
          <div className="absolute inset-0 z-10 flex flex-col bg-white p-3.5 animate-in slide-in-from-right-4 dark:bg-card">
              <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-white/[0.06]">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Sessions</h4>
                  <button onClick={() => setShowLogList(false)} aria-label="Close" className="icon-btn !h-7 !w-7"><X size={14}/></button>
              </div>
              <div className="flex-1 space-y-1.5 overflow-y-auto">
                  {logs.map((log) => (
                      <div key={log.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-2 dark:bg-white/[0.04]">
                          {editingLogId === log.id ? (
                              <div className="flex w-full gap-1">
                                  {isSleep ? (
                                    <>
                                     <input type="number" value={sleepHrs} onChange={e => setSleepHrs(e.target.value)} className={`${smallInput} !py-1`} />
                                     <input type="number" value={sleepMins} onChange={e => setSleepMins(e.target.value)} className={`${smallInput} !py-1`} />
                                    </>
                                  ) : (
                                     <input type="number" value={inputValue} onChange={e => setInputValue(e.target.value)} className={`${smallInput} !py-1`} />
                                  )}
                                  <button onClick={() => handleSaveEdit(log.id!)} aria-label="Save" className="px-1 text-emerald-500"><Check size={14}/></button>
                              </div>
                          ) : (
                              <>
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{formatDuration(log.value || 0)}</span>
                                  <div className="flex gap-0.5">
                                      <button onClick={() => startEditingLog(log)} aria-label="Edit" className="rounded p-1 text-slate-400 hover:text-primary"><Edit2 size={12}/></button>
                                      <button onClick={() => onDeleteLog && onDeleteLog(habit.id, log.id!)} aria-label="Delete" className="rounded p-1 text-slate-400 hover:text-red-500"><Trash2 size={12}/></button>
                                  </div>
                              </>
                          )}
                      </div>
                  ))}
              </div>
          </div>
      )}
    </div>
  );
};

export default HabitCard;
