import React, { useEffect, useState } from 'react';
import { X, Play, Pause, RotateCcw, Check, Coffee, Timer } from 'lucide-react';
import { Todo } from '../types';
import { showSystemNotification } from '../services/reminderService';
import { todayStr } from '../services/todoService';

// A focus (Pomodoro) timer for one task. It counts down to an end time, so it stays right
// when the phone locks or the app goes to the background, and survives a reload.
const KEY = 'lc_focus_timer';
interface Saved { todoId: string; mode: 'focus' | 'break'; length: number; endsAt: number | null; left: number; }

const load = (todoId: string): Saved | null => {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && s.todoId === todoId ? s : null; } catch { return null; }
};
const store = (s: Saved | null) => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* full */ } };

const FOCUS_LENGTHS = [15, 25, 45, 60];

interface Props { todo: Todo; onClose: () => void; onLog: (minutes: number) => void; onDone: () => void; }

const FocusTimer: React.FC<Props> = ({ todo, onClose, onLog, onDone }) => {
  const [st, setSt] = useState<Saved>(() => load(todo.id) || { todoId: todo.id, mode: 'focus', length: 25, endsAt: null, left: 25 * 60 });
  const [, tick] = useState(0);
  const [finished, setFinished] = useState<null | { mode: 'focus' | 'break'; minutes: number }>(null);
  const running = st.endsAt !== null;
  const left = running ? Math.max(0, Math.round((st.endsAt! - Date.now()) / 1000)) : st.left;

  useEffect(() => { store(st); }, [st]);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => tick(n => n + 1), 250);
    return () => window.clearInterval(id);
  }, [running]);

  // Session over.
  useEffect(() => {
    if (!running || left > 0) return;
    const mode = st.mode;
    if (mode === 'focus') onLog(st.length);
    setFinished({ mode, minutes: st.length });
    try { navigator.vibrate?.([200, 100, 200]); } catch { /* not supported */ }
    showSystemNotification(mode === 'focus' ? 'Focus session done' : 'Break over', mode === 'focus' ? `${st.length} min on ${todo.title}. Take a short break.` : `Back to ${todo.title}?`, 'focus-timer');
    const next: Saved = mode === 'focus'
      ? { ...st, mode: 'break', length: 5, endsAt: null, left: 5 * 60 }
      : { ...st, mode: 'focus', length: 25, endsAt: null, left: 25 * 60 };
    setSt(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, running]);

  const startPause = () => {
    setFinished(null);
    setSt(s => (s.endsAt ? { ...s, endsAt: null, left: Math.max(0, Math.round((s.endsAt - Date.now()) / 1000)) } : { ...s, endsAt: Date.now() + s.left * 1000 }));
  };
  const reset = () => setSt(s => ({ ...s, endsAt: null, left: s.length * 60 }));
  const pick = (min: number) => setSt(s => ({ ...s, mode: 'focus', length: min, endsAt: null, left: min * 60 }));
  const close = () => { if (!running) store(null); onClose(); };
  const stopAndLog = () => {
    const spent = Math.floor((st.length * 60 - left) / 60);
    if (st.mode === 'focus' && spent >= 1) onLog(spent);
    store(null);
  };

  const total = st.length * 60;
  const pct = total ? 1 - left / total : 0;
  const R = 108, C = 2 * Math.PI * R;
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');
  const todayMin = (todo.focus || []).filter(f => f.date === todayStr()).reduce((m, f) => m + f.minutes, 0);
  const isBreak = st.mode === 'break';

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-950 text-white animate-in fade-in">
      <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),16px)]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">{isBreak ? <Coffee size={13} /> : <Timer size={13} />}{isBreak ? 'Break' : 'Focus'}</span>
        <button onClick={close} aria-label={running ? 'Hide timer (keeps running)' : 'Close timer'} className="rounded-xl p-2 text-white/70 hover:bg-white/10"><X size={22} /></button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-6">
        <p className="max-w-xs text-center text-lg font-semibold leading-snug">{todo.title}</p>
        <p className="mt-1 text-xs text-white/50">{todayMin ? `${todayMin} min focused today` : todo.list}</p>

        <div className="relative mt-8 h-64 w-64">
          <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90">
            <circle cx="120" cy="120" r={R} stroke="rgba(255,255,255,0.1)" strokeWidth="10" fill="none" />
            <circle cx="120" cy="120" r={R} stroke={isBreak ? '#34d399' : 'url(#fg)'} strokeWidth="10" fill="none" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: 'stroke-dashoffset .3s linear' }} />
            <defs><linearGradient id="fg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#818cf8" /><stop offset="1" stopColor="#c084fc" /></linearGradient></defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-6xl font-bold tabular-nums tracking-tight">{mm}:{ss}</span>
            <span className="mt-1 text-xs font-semibold uppercase tracking-widest text-white/50">{running ? (isBreak ? 'Relax' : 'Stay focused') : 'Paused'}</span>
          </div>
        </div>

        {finished && (
          <p role="status" className="mt-6 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold">
            {finished.mode === 'focus' ? `Nice! ${finished.minutes} min logged. Take a 5 min break.` : 'Break over. Ready for another round?'}
          </p>
        )}

        {!running && !isBreak && (
          <div className="mt-6 flex gap-2">
            {FOCUS_LENGTHS.map(m => (
              <button key={m} onClick={() => pick(m)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${st.length === m ? 'bg-white text-slate-900' : 'bg-white/10 text-white/80 hover:bg-white/15'}`}>{m} min</button>
            ))}
          </div>
        )}

        <div className="mt-8 flex items-center gap-5">
          <button onClick={reset} aria-label="Reset" className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/15"><RotateCcw size={20} /></button>
          <button onClick={startPause} aria-label={running ? 'Pause' : 'Start'} className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-slate-900 shadow-2xl shadow-indigo-500/40 transition active:scale-95">
            {running ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
          </button>
          <button onClick={() => { stopAndLog(); onDone(); }} aria-label="Mark task done" className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/90 text-white hover:bg-emerald-500"><Check size={22} strokeWidth={3} /></button>
        </div>
        <p className="mt-3 text-[11px] text-white/40">✓ ends the session and marks the task done</p>
      </div>
    </div>
  );
};

export default FocusTimer;
