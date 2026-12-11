import React, { useEffect, useRef, useState } from 'react';
import { Check, X, Plus, RotateCcw, Edit2, Trash2, Flame, SkipForward } from 'lucide-react';
import { Habit, HabitStatus, DailyLog, CategoryKind } from '../types';
import { getHabitIcon, getCategoryColor, formatDuration } from './HabitCard';

interface HabitRowProps {
  habit: Habit;
  kind?: CategoryKind;
  streak?: number;
  status?: HabitStatus;
  logs?: DailyLog[];
  loggedValue?: number;
  index: number;
  isMedicine?: boolean;
  doneAt?: number;      // when it was marked done today
  overdue?: boolean;    // its time has passed and it isn't done
  timeBadge?: string;   // single habit in its tile: show the time where the icon goes
  onEdit?: (habit: Habit) => void;
  onAction: (id: string, status: HabitStatus, value?: number) => void;
  onUpdateLog?: (logId: string, newValue: number) => void;
  onDeleteLog?: (habitId: string, logId: string) => void;
}

const SPARK_COLORS = ['#10b981', '#6366f1', '#f59e0b', '#ec4899', '#06b6d4', '#22c55e', '#8b5cf6', '#f97316'];

// Animated round "Done" button: fills green, draws the check and throws a few sparks.
const DoneButton: React.FC<{ done: boolean; celebrate: boolean; alert?: boolean; label: string; onClick: () => void }> = ({ done, celebrate, alert, label, onClick }) => (
  <button
    onClick={onClick}
    aria-label={label}
    aria-pressed={done}
    className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-300 active:scale-90 ${
      done
        ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
        : `border-2 ${alert ? 'border-rose-400 dark:border-rose-400/70' : 'border-slate-300 dark:border-white/20'} bg-white text-transparent hover:border-primary-400 hover:text-primary-400/60 dark:bg-white/[0.03]`
    } ${celebrate ? 'done-pop' : ''}`}
  >
    {celebrate && (
      <>
        <span className="done-ring pointer-events-none absolute inset-0 rounded-full bg-emerald-400" />
        {SPARK_COLORS.map((c, i) => (
          <span key={i} className="done-spark pointer-events-none absolute left-1/2 top-1/2 -ml-1 -mt-1 h-2 w-2 rounded-full"
            style={{ background: c, ['--a' as string]: `${i * 45}deg`, animationDelay: `${(i % 2) * 40}ms` } as React.CSSProperties} />
        ))}
      </>
    )}
    <svg viewBox="0 0 24 24" className="relative h-5 w-5" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" className={celebrate ? 'done-draw' : ''} />
    </svg>
  </button>
);

const HabitRow: React.FC<HabitRowProps> = ({ habit, kind = 'simple' as CategoryKind, streak = 0, status, logs = [], loggedValue = 0, index, isMedicine = false, doneAt, overdue = false, timeBadge, onEdit, onAction, onUpdateLog, onDeleteLog }) => {
  const [celebrate, setCelebrate] = useState(false);
  const [showInput, setShowInput] = useState(false);
  const [showSessions, setShowSessions] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [mins, setMins] = useState('');
  const [hrs, setHrs] = useState('');
  const timer = useRef<number>();

  const isCompleted = status === HabitStatus.COMPLETED;
  const isSkipped = status === HabitStatus.SKIPPED;
  const requiresValue = kind !== 'simple';
  const isSleep = kind === 'sleep';

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const prevStatus = useRef(status);
  useEffect(() => {
    if (prevStatus.current !== HabitStatus.COMPLETED && status === HabitStatus.COMPLETED && !celebrate) playCelebration();
    prevStatus.current = status;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const playCelebration = () => {
    setCelebrate(true);
    try { navigator.vibrate?.(18); } catch {}
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCelebrate(false), 900);
  };

  const readValue = (): number | null => {
    if (isSleep) {
      const h = parseInt(hrs || '0', 10), m = parseInt(mins || '0', 10);
      if (isNaN(h) || isNaN(m) || h < 0 || m < 0 || m >= 60) { alert('Invalid time'); return null; }
      const total = h * 60 + m;
      if (total > 720) { alert('Max 12 hours'); return null; }
      return total > 0 ? total : null;
    }
    const v = parseInt(mins, 10);
    if (isNaN(v) || v <= 0 || v > 600) { alert('Enter valid minutes (1-600)'); return null; }
    return v;
  };

  const resetInputs = () => { setMins(''); setHrs(''); };

  const handleDoneTap = () => {
    if (requiresValue) { setShowInput(v => !v); setEditingLogId(null); resetInputs(); return; }
    if (isCompleted) { onAction(habit.id, HabitStatus.PENDING); return; }
    playCelebration();
    onAction(habit.id, HabitStatus.COMPLETED);
  };

  const saveValue = () => {
    const v = readValue();
    if (v === null) return;
    if (!isCompleted) playCelebration();
    onAction(habit.id, HabitStatus.COMPLETED, v);
    resetInputs(); setShowInput(false);
  };

  const startEdit = (log: DailyLog) => {
    setEditingLogId(log.id!);
    if (isSleep) { setHrs(String(Math.floor((log.value || 0) / 60))); setMins(String((log.value || 0) % 60)); }
    else setMins(String(log.value || 0));
  };

  const saveEdit = (logId: string) => {
    const v = readValue();
    if (v === null || !onUpdateLog) return;
    onUpdateLog(logId, v); setEditingLogId(null); resetInputs();
  };

  const input = 'w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-center text-sm font-semibold text-slate-900 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary/15 dark:border-white/10 dark:bg-white/[0.06] dark:text-white';
  const valueFields = (
    isSleep ? (
      <div className="flex flex-1 gap-1.5">
        <input type="number" inputMode="numeric" value={hrs} onChange={e => setHrs(e.target.value)} placeholder="Hr" className={input} />
        <input type="number" inputMode="numeric" value={mins} onChange={e => setMins(e.target.value)} placeholder="Min" className={input} />
      </div>
    ) : (
      <input type="number" inputMode="numeric" value={mins} onChange={e => setMins(e.target.value)} placeholder="Minutes" autoFocus className={`${input} flex-1`} />
    )
  );

  const tone = isCompleted
    ? 'bg-emerald-50/80 dark:bg-emerald-500/[0.08]'
    : isSkipped
      ? 'bg-slate-100/60 dark:bg-white/[0.02]'
      : '';

  return (
    <li className="row-in" style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}>
      <div className={`min-w-0 rounded-xl transition-colors duration-500 ${tone} ${celebrate ? 'row-glow' : ''}`}>
        <div className="flex items-center gap-3 p-2.5 pl-3">
          <div
            role={onEdit ? 'button' : undefined}
            tabIndex={onEdit ? 0 : undefined}
            aria-label={onEdit ? `Edit ${habit.title}` : undefined}
            onClick={onEdit ? () => onEdit(habit) : undefined}
            onKeyDown={onEdit ? e => { if (e.key === 'Enter') onEdit(habit); } : undefined}
            className={`flex min-w-0 flex-1 items-center gap-3 ${onEdit ? 'cursor-pointer rounded-lg' : ''}`}
          >
            {timeBadge ? (
              <div className={`flex h-11 min-w-[3.25rem] shrink-0 flex-col items-center justify-center rounded-xl px-2 transition-colors duration-500 ${isCompleted ? 'bg-emerald-500 text-white' : overdue ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400' : 'bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400'}`}>
                <span className="text-[13px] font-bold tabular-nums leading-none">{timeBadge}</span>
              </div>
            ) : (
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-300 ${isCompleted ? 'bg-emerald-100 dark:bg-emerald-500/15' : 'bg-slate-100 dark:bg-white/[0.06]'} ${isSkipped ? 'opacity-50' : ''}`}>
              {getHabitIcon(habit.title, habit.category, kind)}
              </div>
            )}

            <div className={`min-w-0 flex-1 ${isSkipped ? 'opacity-60' : ''}`}>
              <h3 className={`line-clamp-2 break-words text-[15px] font-semibold leading-tight transition-colors duration-300 ${isCompleted ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'} ${isSkipped ? 'line-through decoration-slate-400' : ''}`}>{habit.title}</h3>
              {habit.description && <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{habit.description}</p>}
              <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <span className={`shrink-0 rounded px-1.5 py-px text-[9px] font-bold uppercase tracking-wider ${getCategoryColor(habit.category)}`}>{habit.category}</span>
                {isSkipped && <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold"><SkipForward size={10} /> Skipped</span>}
                {requiresValue && loggedValue > 0 && (
                  <button onClick={() => setShowSessions(v => !v)} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-px text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {formatDuration(loggedValue)} <Edit2 size={9} />
                  </button>
                )}
                {isCompleted && doneAt && (
                  <span className="shrink-0 font-semibold text-emerald-600 dark:text-emerald-400">{isMedicine ? 'Taken' : 'Done'} at {new Date(doneAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                )}
                {!isCompleted && !isSkipped && overdue && (
                  <span className={`shrink-0 font-semibold ${isMedicine ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>{isMedicine ? 'Missed' : 'Overdue'} · due {habit.time}</span>
                )}
                {!isMedicine && streak > 0 && <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-orange-500"><Flame size={11} strokeWidth={2.5} />{streak}</span>}
              </div>
            </div>

          </div>
          {isSkipped ? (
            <button onClick={() => onAction(habit.id, HabitStatus.PENDING)} aria-label={`Undo skip for ${habit.title}`} className="icon-btn shrink-0"><RotateCcw size={16} /></button>
          ) : (
            <>
              {!isCompleted && (
                <button onClick={() => onAction(habit.id, HabitStatus.SKIPPED)} aria-label={`Skip ${habit.title}`} title="Skip today" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-slate-100 hover:text-slate-500 active:scale-90 dark:text-slate-500 dark:hover:bg-white/[0.06]"><SkipForward size={17} /></button>
              )}
              {requiresValue && isCompleted ? (
                <button onClick={handleDoneTap} aria-label={`Add more to ${habit.title}`} className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md shadow-emerald-500/30 ${celebrate ? 'done-pop' : ''}`}><Plus size={20} strokeWidth={3} /></span>
                </button>
              ) : (
                <DoneButton done={isCompleted} celebrate={celebrate} alert={overdue && isMedicine} label={isCompleted ? `Undo ${habit.title}` : `Mark ${habit.title} done`} onClick={handleDoneTap} />
              )}
            </>
          )}
        </div>

        {showInput && (
          <div className="flex items-center gap-1.5 border-t border-slate-100 p-2.5 dark:border-white/[0.06]">
            {valueFields}
            <button onClick={() => setShowInput(false)} aria-label="Cancel" className="rounded-lg bg-slate-100 p-2.5 text-slate-500 dark:bg-white/[0.06]"><X size={15} /></button>
            <button onClick={saveValue} aria-label="Save" className="rounded-lg bg-primary p-2.5 text-white"><Check size={15} strokeWidth={3} /></button>
          </div>
        )}

        {showSessions && logs.length > 0 && (
          <ul className="space-y-1 border-t border-slate-100 p-2.5 dark:border-white/[0.06]">
            {logs.map(log => (
              <li key={log.id} className="flex items-center justify-between rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-white/[0.04]">
                {editingLogId === log.id ? (
                  <div className="flex w-full items-center gap-1.5">
                    {valueFields}
                    <button onClick={() => saveEdit(log.id!)} aria-label="Save" className="p-1.5 text-emerald-500"><Check size={15} /></button>
                  </div>
                ) : (
                  <>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{formatDuration(log.value || 0)}</span>
                    <div className="flex gap-0.5">
                      <button onClick={() => startEdit(log)} aria-label="Edit" className="rounded p-1 text-slate-400 hover:text-primary"><Edit2 size={13} /></button>
                      <button onClick={() => onDeleteLog?.(habit.id, log.id!)} aria-label="Delete" className="rounded p-1 text-slate-400 hover:text-red-500"><Trash2 size={13} /></button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
};

export default HabitRow;
