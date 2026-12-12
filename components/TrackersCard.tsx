import React, { useState } from 'react';
import { Droplets, Footprints, Minus, Plus, Settings2, X } from 'lucide-react';
import { getTrackerValues, setTrackerValue, getTrackerGoals, getSettings, saveSettings } from '../services/storageService';

// Water, steps and mood on Today: quick + buttons and a ring for the daily goal.
// iPhone Health can't be read by a web app, so steps are typed in or added in chunks.

const MOODS = [
  { v: 1, e: '😞', label: 'Bad' },
  { v: 2, e: '😕', label: 'Low' },
  { v: 3, e: '😐', label: 'Okay' },
  { v: 4, e: '🙂', label: 'Good' },
  { v: 5, e: '😄', label: 'Great' },
];

const Ring: React.FC<{ pct: number; color: string; children: React.ReactNode }> = ({ pct, color, children }) => {
  const r = 19, c = 2 * Math.PI * r;
  return (
    <div className="relative h-12 w-12 shrink-0">
      <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90">
        <circle cx="24" cy="24" r={r} strokeWidth="5" fill="none" className="stroke-slate-100 dark:stroke-white/[0.06]" />
        <circle cx="24" cy="24" r={r} strokeWidth="5" fill="none" stroke={color} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - c * Math.min(1, pct)} className="transition-all duration-700 ease-out" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
};

interface Props { today: string; onChange?: () => void; showAll?: boolean; onClose?: () => void; only?: 'water' }

const TrackersCard: React.FC<Props> = ({ today, onChange, showAll, onClose, only }) => {
  const [, bump] = useState(0);
  const [editing, setEditing] = useState(false);
  const [stepsInput, setStepsInput] = useState<string | null>(null);
  const goals = getTrackerGoals();
  const shown = only ? { water: true, steps: false, mood: false } : showAll ? { water: true, steps: true, mood: true } : { water: true, steps: true, mood: true, ...(getSettings().trackers || {}) };
  const water = getTrackerValues('water')[today] || 0;
  const steps = getTrackerValues('steps')[today] || 0;
  const mood = getTrackerValues('mood')[today] || 0;

  const set = (kind: 'water' | 'steps' | 'mood', v: number) => {
    try { navigator.vibrate?.(8); } catch { /* not supported */ }
    setTrackerValue(kind, today, v);
    bump(n => n + 1);
    onChange?.();
  };
  const saveGoal = (patch: { water?: number; steps?: number }) => {
    const s = getSettings();
    saveSettings({ ...s, trackerGoals: { ...(s.trackerGoals || {}), ...patch } });
    bump(n => n + 1);
    onChange?.();
  };
  const toggleShown = (k: 'water' | 'steps' | 'mood') => {
    const s = getSettings();
    saveSettings({ ...s, trackers: { ...shown, [k]: !shown[k] } });
    bump(n => n + 1);
  };

  if (!shown.water && !shown.steps && !shown.mood && !editing) {
    return (
      <button onClick={() => setEditing(true)} className="w-full text-center text-[11px] font-semibold text-slate-400 hover:text-primary">Show water, steps & mood trackers</button>
    );
  }

  return (
    <section className="surface p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="section-title">{only ? 'Water today' : 'Water · steps · mood'}</h2>
        <div className="flex items-center gap-1">
          <button onClick={() => setEditing(e => !e)} aria-label={editing ? 'Close tracker settings' : 'Tracker settings'} className="icon-btn !h-7 !w-7">
            {editing ? <X size={15} /> : <Settings2 size={15} />}
          </button>
          {onClose && !editing && <button onClick={onClose} aria-label="Close trackers" className="icon-btn !h-7 !w-7"><X size={15} /></button>}
        </div>
      </div>

      {editing && (
        <div className="mb-4 space-y-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/[0.03]">
          <label className="flex items-center justify-between gap-3">
            <span className="font-medium text-slate-700 dark:text-slate-200">Water goal (glasses of 250 ml)</span>
            <input type="number" inputMode="numeric" min={1} max={30} defaultValue={goals.water}
              onBlur={e => { const v = parseInt(e.target.value, 10); if (v > 0) saveGoal({ water: v }); }}
              className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-right font-semibold dark:border-white/10 dark:bg-white/[0.04] dark:text-white" />
          </label>
          {!only && <label className="flex items-center justify-between gap-3">
            <span className="font-medium text-slate-700 dark:text-slate-200">Steps goal</span>
            <input type="number" inputMode="numeric" min={500} step={500} defaultValue={goals.steps}
              onBlur={e => { const v = parseInt(e.target.value, 10); if (v > 0) saveGoal({ steps: v }); }}
              className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-right font-semibold dark:border-white/10 dark:bg-white/[0.04] dark:text-white" />
          </label>}
          {!showAll && (
          <div className="flex flex-wrap gap-2 pt-1">
            {(['water', 'steps', 'mood'] as const).map(k => (
              <button key={k} onClick={() => toggleShown(k)} aria-pressed={shown[k]}
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 transition ${shown[k] ? 'bg-primary-50 text-primary ring-primary-200 dark:bg-primary/15 dark:text-primary-400 dark:ring-primary/30' : 'text-slate-400 ring-slate-200 dark:ring-white/10'}`}>
                {shown[k] ? '✓ ' : ''}{k}
              </button>
            ))}
          </div>
          )}
        </div>
      )}

      <div className={`grid gap-2.5 ${only ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {shown.water && (
          <div className="rounded-xl bg-sky-50/80 p-2.5 dark:bg-sky-500/[0.08]">
            <div className="flex items-center gap-2">
              <Ring pct={water / goals.water} color="#0ea5e9"><Droplets size={16} className="text-sky-500" /></Ring>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700/70 dark:text-sky-300/70">Water</p>
                <p className="text-base font-bold leading-tight tabular-nums text-slate-900 dark:text-white">{water}<span className="text-xs font-semibold text-slate-400">/{goals.water}</span></p>
                <p className="text-[10px] font-medium text-slate-400">{water >= goals.water ? '🎉 goal reached' : 'glasses'}</p>
              </div>
            </div>
            <div className="mt-2 flex gap-1.5">
              <button onClick={() => set('water', water - 1)} disabled={!water} aria-label="Remove a glass of water" className="flex h-8 w-10 items-center justify-center rounded-lg bg-white text-sky-600 ring-1 ring-sky-200 transition active:scale-90 disabled:opacity-30 dark:bg-white/[0.04] dark:text-sky-300 dark:ring-sky-500/25"><Minus size={15} /></button>
              <button onClick={() => set('water', water + 1)} aria-label="Add a glass of water" className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-sky-500 text-xs font-bold text-white shadow-sm shadow-sky-500/30 transition active:scale-95"><Plus size={15} strokeWidth={2.6} /> Glass</button>
            </div>
          </div>
        )}

        {shown.steps && (
          <div className="rounded-xl bg-emerald-50/80 p-2.5 dark:bg-emerald-500/[0.08]">
            <div className="flex items-center gap-2">
              <Ring pct={steps / goals.steps} color="#10b981"><Footprints size={16} className="text-emerald-500" /></Ring>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700/70 dark:text-emerald-300/70">Steps</p>
                {stepsInput !== null ? (
                  <form onSubmit={e => { e.preventDefault(); (e.currentTarget.elements[0] as HTMLInputElement).blur(); }}>
                    <input autoFocus type="number" inputMode="numeric" value={stepsInput} onChange={e => setStepsInput(e.target.value)} onBlur={() => { set('steps', parseInt(stepsInput, 10) || 0); setStepsInput(null); }}
                      aria-label="Steps today" className="w-[4.5rem] rounded-md border border-emerald-300 bg-white px-1.5 py-0.5 text-base font-bold tabular-nums dark:border-emerald-500/30 dark:bg-white/[0.04] dark:text-white" />
                  </form>
                ) : (
                  <button onClick={() => setStepsInput(String(steps || ''))} aria-label="Type today's steps" className="block text-left text-base font-bold leading-tight tabular-nums text-slate-900 underline decoration-emerald-300 decoration-dotted underline-offset-4 dark:text-white">{steps.toLocaleString()}</button>
                )}
                <p className="text-[10px] font-medium text-slate-400">{steps >= goals.steps ? '🎉 goal reached' : `of ${goals.steps.toLocaleString()}`}</p>
              </div>
            </div>
            <div className="mt-2 flex gap-1.5">
              <button onClick={() => set('steps', steps + 500)} aria-label="Add 500 steps" className="flex h-8 w-12 items-center justify-center rounded-lg bg-white text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 transition active:scale-90 dark:bg-white/[0.04] dark:text-emerald-300 dark:ring-emerald-500/25">+500</button>
              <button onClick={() => set('steps', steps + 1000)} aria-label="Add 1000 steps" className="flex h-8 flex-1 items-center justify-center rounded-lg bg-emerald-500 text-xs font-bold text-white shadow-sm shadow-emerald-500/30 transition active:scale-95">+1,000</button>
            </div>
          </div>
        )}
      </div>

      {shown.mood && (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-amber-50/80 px-2.5 py-1.5 dark:bg-amber-500/[0.08]">
          <p className="w-12 shrink-0 text-[10px] font-bold uppercase leading-tight tracking-wider text-amber-700/70 dark:text-amber-300/70">Mood today</p>
          <div className="flex flex-1 justify-between" role="radiogroup" aria-label="Mood">
            {MOODS.map(m => (
              <button key={m.v} role="radio" aria-checked={mood === m.v} aria-label={m.label} onClick={() => set('mood', mood === m.v ? 0 : m.v)}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-[22px] transition active:scale-90 ${mood === m.v ? 'scale-110 bg-white shadow-sm ring-2 ring-amber-400 dark:bg-card' : mood ? 'opacity-40 grayscale-[40%]' : ''}`}>
                {m.e}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default TrackersCard;
