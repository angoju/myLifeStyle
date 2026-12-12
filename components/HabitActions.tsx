import React, { useState } from 'react';
import { X, Trash2, Check, Pencil } from 'lucide-react';
import { Habit } from '../types';
import { getHabits, saveHabits, updateCategory, getCategoryIdByName } from '../services/storageService';

const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const Sheet: React.FC<{ title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }> = ({ title, subtitle, onClose, children }) => (
  <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/40 backdrop-blur-sm animate-in fade-in sm:items-center" onClick={onClose}>
    <div role="dialog" aria-label={title} className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-8 shadow-2xl animate-in slide-in-from-bottom-6 dark:bg-card sm:rounded-3xl sm:pb-5" onClick={e => e.stopPropagation()}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
          {subtitle && <p className="truncate text-xs text-slate-400">{subtitle}</p>}
        </div>
        <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={18} /></button>
      </div>
      {children}
    </div>
  </div>
);

const commit = (fn: (all: Habit[]) => Habit[], done: () => void) => { saveHabits(fn(getHabits())); done(); };

// One time of a habit: change the time in place, skip it on some days, or delete just this time.
export const TimeSheet: React.FC<{ dose: Habit; siblings: number; onClose: () => void; onChanged: () => void; onFullEdit: (h: Habit) => void }> = ({ dose, siblings, onClose, onChanged, onFullEdit }) => {
  const [time, setTime] = useState(dose.time);
  const [days, setDays] = useState<number[]>(dose.frequency?.length ? dose.frequency : [0, 1, 2, 3, 4, 5, 6]);
  const done = () => { onChanged(); onClose(); };
  const save = () => {
    if (!time || !days.length) return;
    commit(all => all.map(h => (h.id === dose.id ? { ...h, time, frequency: [...days].sort() } : h)), done);
  };
  const remove = () => {
    const last = siblings <= 1;
    if (!confirm(last ? `Delete "${dose.title}"? This is its only time.` : `Delete the ${dose.time} time of "${dose.title}"?`)) return;
    commit(all => all.filter(h => h.id !== dose.id), done);
  };
  return (
    <Sheet title={`${dose.title} · ${dose.time}`} subtitle="Change this time, or delete it" onClose={onClose}>
      <label className="field-label">Time</label>
      <input type="time" value={time} onChange={e => setTime(e.target.value)} className="field" aria-label="Time" />
      <label className="field-label mt-4">Days for this time</label>
      <div className="grid grid-cols-7 gap-1.5">
        {DAY_LABELS.map((d, i) => {
          const on = days.includes(i);
          return (
            <button key={d} onClick={() => setDays(on ? days.filter(x => x !== i) : [...days, i])} aria-pressed={on}
              className={`rounded-lg py-2 text-xs font-bold transition ${on ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400'}`}>{d}</button>
          );
        })}
      </div>
      <div className="mt-6 flex gap-2.5">
        <button onClick={remove} aria-label="Delete this time" className="flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-4 text-sm font-semibold text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400">
          <Trash2 size={17} /> Delete
        </button>
        <button onClick={() => { onClose(); onFullEdit(dose); }} className="btn-ghost !px-3.5 text-sm"><Pencil size={15} /> More</button>
        <button onClick={save} disabled={!time || !days.length} className="btn-primary flex-1 disabled:opacity-50"><Check size={18} strokeWidth={2.5} /> Update</button>
      </div>
    </Sheet>
  );
};

// A habit with all its times: rename, change the note, or delete every time at once.
export const ItemSheet: React.FC<{ doses: Habit[]; onClose: () => void; onChanged: () => void }> = ({ doses, onClose, onChanged }) => {
  const first = doses[0];
  const ids = new Set(doses.map(d => d.id));
  const [title, setTitle] = useState(first.title);
  const [note, setNote] = useState(first.description || '');
  const done = () => { onChanged(); onClose(); };
  const save = () => {
    if (!title.trim()) return;
    commit(all => all.map(h => (ids.has(h.id) ? { ...h, title: title.trim(), description: note.trim() } : h)), done);
  };
  const remove = () => {
    if (!confirm(`Delete "${first.title}" and all ${doses.length} time${doses.length > 1 ? 's' : ''}? Past history stays.`)) return;
    commit(all => all.filter(h => !ids.has(h.id)), done);
  };
  return (
    <Sheet title={first.title} subtitle={`${first.category} · ${doses.map(d => d.time).join(', ')}`} onClose={onClose}>
      <label className="field-label">Name</label>
      <input value={title} onChange={e => setTitle(e.target.value)} className="field" aria-label="Name" />
      <label className="field-label mt-4">Note {doses.length > 1 && <span className="normal-case tracking-normal text-slate-400">(all times)</span>}</label>
      <input value={note} onChange={e => setNote(e.target.value)} className="field" aria-label="Note" />
      <p className="mt-3 text-xs text-slate-400">To change one time, tap its chip in the list.</p>
      <div className="mt-6 flex gap-2.5">
        <button onClick={remove} aria-label="Delete all times" className="flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-4 text-sm font-semibold text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400">
          <Trash2 size={17} /> Delete all
        </button>
        <button onClick={save} disabled={!title.trim()} className="btn-primary flex-1 disabled:opacity-50"><Check size={18} strokeWidth={2.5} /> Update</button>
      </div>
    </Sheet>
  );
};

// A whole category: rename it (habits move with it) or delete every habit in it.
export const CategorySheet: React.FC<{ name: string; count: number; onClose: () => void; onChanged: () => void }> = ({ name, count, onClose, onChanged }) => {
  const [value, setValue] = useState(name);
  const done = () => { onChanged(); onClose(); };
  const save = () => {
    const next = value.trim();
    if (!next || next === name) return onClose();
    try {
      const id = getCategoryIdByName(name);
      if (id) updateCategory(id, next);
      else saveHabits(getHabits().map(h => (h.category === name ? { ...h, category: next } : h)));
    } catch (e: any) { alert(e?.message || 'Could not rename'); return; }
    done();
  };
  const remove = () => {
    if (!confirm(`Delete all ${count} habit${count > 1 ? 's' : ''} in ${name}? Past history stays.`)) return;
    commit(all => all.filter(h => h.category !== name), done);
  };
  return (
    <Sheet title={name} subtitle={`${count} habit${count > 1 ? 's' : ''}`} onClose={onClose}>
      <label className="field-label">Category name</label>
      <input value={value} onChange={e => setValue(e.target.value)} className="field" aria-label="Category name" />
      <div className="mt-6 flex gap-2.5">
        <button onClick={remove} aria-label="Delete category habits" className="flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-4 text-sm font-semibold text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400">
          <Trash2 size={17} /> Delete all
        </button>
        <button onClick={save} disabled={!value.trim()} className="btn-primary flex-1 disabled:opacity-50"><Check size={18} strokeWidth={2.5} /> Update</button>
      </div>
    </Sheet>
  );
};
