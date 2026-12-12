import React, { useState } from 'react';
import { X, Check, Trash2, Star, Timer, Sparkles, Bell, BellOff, Plus, ChevronDown, CalendarDays, Clock, Repeat, Flag, ListTodo, StickyNote } from 'lucide-react';
import { Todo, TodoPriority, TodoRepeat, SubTask } from '../types';
import { addDays, todayStr, REPEAT_LABEL, PRIORITY_STYLE, friendlyDate, friendlyTime } from '../services/todoService';

// A date/time box that looks the same on every phone. iPhone Safari draws native date/time
// inputs at its own size (an empty time input even collapses), so the native input sits
// invisibly on top of our own box: tapping it still opens the phone's own picker.
const PickerField: React.FC<{ type: 'date' | 'time'; label: string; value?: string; display?: string; placeholder: string; icon: React.ReactNode; onChange: (v: string | undefined) => void }> =
  ({ type, label, value, display, placeholder, icon, onChange }) => (
    <div className="relative">
      <div className={`field flex h-[3.25rem] items-center gap-2 !py-0 ${value ? '' : '!text-slate-400'}`}>
        <span className={value ? 'text-primary dark:text-primary-400' : 'text-slate-400'}>{icon}</span>
        <span className="min-w-0 flex-1 truncate">{display || placeholder}</span>
      </div>
      <input type={type} aria-label={label} value={value || ''}
        onChange={e => onChange(e.target.value || undefined)}
        onClick={e => { try { (e.currentTarget as any).showPicker?.(); } catch { /* not allowed here */ } }}
        className="picker-overlay absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      {value && (
        <button type="button" onClick={() => onChange(undefined)} aria-label={`Clear ${label.toLowerCase()}`}
          className="absolute right-2 top-1/2 z-[1] -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10"><X size={15} /></button>
      )}
    </div>
  );

const genId = () => Math.random().toString(36).slice(2, 11);

interface Props {
  initial: Partial<Todo>;
  lists: string[];
  onSave: (t: Todo) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
  onNewList: () => string | null;
  onFocus?: (t: Todo) => void;
  onMakeHabit?: (t: Todo) => void;
}

const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${on ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-300'}`;

const TodoEditor: React.FC<Props> = ({ initial, lists, onSave, onDelete, onClose, onNewList, onFocus, onMakeHabit }) => {
  const [t, setT] = useState<Partial<Todo>>({ list: lists[0] || 'Personal', priority: 'none', repeat: 'none', subtasks: [], ...initial });
  const [subDraft, setSubDraft] = useState('');
  const today = todayStr();
  const set = (patch: Partial<Todo>) => setT(prev => ({ ...prev, ...patch }));

  const build = (): Todo | null => {
    const title = (t.title || '').trim();
    if (!title) { alert('Please type what you need to do.'); return null; }
    const pendingSub = subDraft.trim();
    const subtasks = [...(t.subtasks || []), ...(pendingSub ? [{ id: genId(), title: pendingSub, done: false }] : [])].filter(s => s.title.trim());
    const now = Date.now();
    return {
      id: t.id || genId(),
      title,
      notes: (t.notes || '').trim() || undefined,
      list: t.list || lists[0] || 'Personal',
      dueDate: t.dueDate || undefined,
      time: t.dueDate ? (t.time || undefined) : undefined,
      remind: !!(t.dueDate && t.time && t.remind),
      repeat: t.dueDate ? (t.repeat || 'none') : 'none',
      starred: !!t.starred,
      priority: t.priority || 'none',
      subtasks,
      done: !!t.done,
      doneAt: t.doneAt,
      createdAt: t.createdAt || now,
      updatedAt: now,
      order: t.order,
      focus: t.focus,
      history: t.history,
      photos: t.photos,
    } as Todo;
  };
  const save = () => { const x = build(); if (x) onSave(x); };

  const addSub = () => {
    const title = subDraft.trim();
    if (!title) return;
    set({ subtasks: [...(t.subtasks || []), { id: genId(), title, done: false }] });
    setSubDraft('');
  };
  const updateSub = (id: string, patch: Partial<SubTask>) => set({ subtasks: (t.subtasks || []).map(s => (s.id === id ? { ...s, ...patch } : s)) });
  const removeSub = (id: string) => set({ subtasks: (t.subtasks || []).filter(s => s.id !== id) });

  const dateChips: { label: string; value?: string }[] = [
    { label: 'Today', value: today },
    { label: 'Tomorrow', value: addDays(today, 1) },
    { label: 'Next week', value: addDays(today, 7) },
    { label: 'No date', value: undefined },
  ];
  const repeats: TodoRepeat[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
  const priorities: TodoPriority[] = ['none', 'low', 'medium', 'high'];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-in slide-in-from-bottom-10 dark:bg-card sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.id ? 'Edit task' : 'New task'}</h2>
          <div className="flex items-center gap-1">
            {onFocus && (
              <button onClick={() => { const x = build(); if (x) onFocus(x); }} className="mr-1 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-primary hover:bg-indigo-100 dark:bg-primary/15 dark:text-primary-400">
                <Timer size={14} /> Focus
              </button>
            )}
            <button onClick={() => set({ starred: !t.starred })} aria-label={t.starred ? 'Unstar' : 'Star'} aria-pressed={!!t.starred} className="icon-btn">
              <Star size={20} className={t.starred ? 'fill-amber-400 text-amber-400' : ''} />
            </button>
            <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20} /></button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div>
            <input autoFocus={!t.id} value={t.title || ''} onChange={e => set({ title: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') save(); }}
              placeholder="What do you need to do?" className="field !text-base !font-semibold" />
          </div>

          <div>
            <label className="field-label flex items-center gap-1.5"><ListTodo size={13} /> List</label>
            <div className="relative">
              <select value={t.list} onChange={e => {
                if (e.target.value === '__new') { const n = onNewList(); if (n) set({ list: n }); return; }
                set({ list: e.target.value });
              }} className="field appearance-none cursor-pointer pr-10">
                {[...new Set([...lists, t.list || ''])].filter(Boolean).map(l => <option key={l} value={l}>{l}</option>)}
                <option value="__new">+ New list…</option>
              </select>
              <ChevronDown size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          <div>
            <label className="field-label flex items-center gap-1.5"><CalendarDays size={13} /> Due date {t.dueDate && <span className="normal-case tracking-normal text-primary dark:text-primary-400">· {friendlyDate(t.dueDate, today)}</span>}</label>
            <div className="mb-2.5 flex flex-wrap gap-2">
              {dateChips.map(c => (
                <button key={c.label} type="button" onClick={() => set({ dueDate: c.value, ...(c.value ? {} : { time: undefined, remind: false, repeat: 'none' as TodoRepeat }) })} className={chip(t.dueDate === c.value)}>{c.label}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <PickerField type="date" label="Pick a date" value={t.dueDate} placeholder="Pick date" icon={<CalendarDays size={16} />}
                display={t.dueDate ? friendlyDate(t.dueDate, today) : undefined}
                onChange={v => set(v ? { dueDate: v } : { dueDate: undefined, time: undefined, remind: false, repeat: 'none' })} />
              <PickerField type="time" label="Time" value={t.time} placeholder="Add time" icon={<Clock size={16} />}
                display={t.time ? friendlyTime(t.time) : undefined}
                onChange={v => set({ time: v, dueDate: v ? (t.dueDate || today) : t.dueDate, remind: v ? (t.time ? t.remind : true) : false })} />
            </div>
            {t.time && (
              <button type="button" onClick={() => set({ remind: !t.remind })} aria-pressed={!!t.remind}
                className={`mt-3 flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${t.remind ? 'border-primary-200 bg-primary-50 dark:border-primary/30 dark:bg-primary/10' : 'border-slate-200 dark:border-white/10'}`}>
                {t.remind ? <Bell size={18} className="text-primary dark:text-primary-400" /> : <BellOff size={18} className="text-slate-400" />}
                <span className="flex-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{t.remind ? 'Remind me at this time' : 'No reminder'}</span>
                <span className={`relative h-6 w-10 rounded-full transition ${t.remind ? 'bg-primary' : 'bg-slate-300 dark:bg-white/15'}`}>
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${t.remind ? 'left-[1.125rem]' : 'left-0.5'}`} />
                </span>
              </button>
            )}
          </div>

          <div>
            <label className="field-label flex items-center gap-1.5"><Repeat size={13} /> Repeat</label>
            <div className="flex flex-wrap gap-2">
              {repeats.map(r => (
                <button key={r} type="button" onClick={() => set({ repeat: r, dueDate: r !== 'none' ? (t.dueDate || today) : t.dueDate })} className={chip((t.repeat || 'none') === r)}>
                  {r === 'none' ? 'Never' : REPEAT_LABEL[r]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="field-label flex items-center gap-1.5"><Flag size={13} /> Priority</label>
            <div className="grid grid-cols-4 gap-2">
              {priorities.map(p => {
                const on = (t.priority || 'none') === p;
                const st = p !== 'none' ? PRIORITY_STYLE[p] : null;
                return (
                  <button key={p} type="button" onClick={() => set({ priority: p })} aria-pressed={on}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition active:scale-95 ${on ? `${st ? st.ring : 'border-slate-400'} bg-slate-50 text-slate-900 dark:bg-white/[0.06] dark:text-white` : 'border-slate-200 text-slate-500 dark:border-white/10 dark:text-slate-400'}`}>
                    {st && <span className={`h-2 w-2 rounded-full ${st.dot}`} />}{st ? st.label : 'None'}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="field-label">Sub-tasks {t.subtasks?.length ? <span className="normal-case tracking-normal">· {t.subtasks.filter(s => s.done).length}/{t.subtasks.length}</span> : null}</label>
            <ul className="space-y-1.5">
              {(t.subtasks || []).map(s => (
                <li key={s.id} className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/[0.04]">
                  <button onClick={() => updateSub(s.id, { done: !s.done })} aria-label={s.done ? 'Mark not done' : 'Mark done'}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${s.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 dark:border-white/20'}`}>
                    {s.done && <Check size={12} strokeWidth={3.5} />}
                  </button>
                  <input value={s.title} onChange={e => updateSub(s.id, { title: e.target.value })}
                    className={`min-w-0 flex-1 bg-transparent text-sm font-medium outline-none ${s.done ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-slate-100'}`} />
                  <button onClick={() => removeSub(s.id)} aria-label="Remove sub-task" className="text-slate-400 hover:text-red-500"><X size={16} /></button>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-2">
              <input value={subDraft} onChange={e => setSubDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } }}
                placeholder="Add a sub-task" className="field !py-2.5" />
              <button onClick={addSub} aria-label="Add sub-task" className="btn-ghost !px-3"><Plus size={18} /></button>
            </div>
          </div>

          <div>
            <label className="field-label flex items-center gap-1.5"><StickyNote size={13} /> Notes</label>
            <textarea value={t.notes || ''} onChange={e => set({ notes: e.target.value })} rows={3} placeholder="Add details, links or an address" className="field resize-none" />
          </div>

          {onMakeHabit && t.id && (
            <button onClick={() => { const x = build(); if (x) onMakeHabit(x); }} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-primary-200 px-4 py-3 text-left transition hover:bg-primary-50 dark:border-primary/30 dark:hover:bg-primary/10">
              <Sparkles size={18} className="shrink-0 text-primary dark:text-primary-400" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-900 dark:text-white">Turn into a daily habit</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">Moves it to your routine with streaks and reminders</span>
              </span>
            </button>
          )}
        </div>

        <div className="flex gap-3 border-t border-slate-100 px-5 py-4 dark:border-white/[0.06]">
          {t.id && onDelete && (
            <button onClick={() => onDelete(t.id!)} aria-label="Delete task" className="flex items-center justify-center rounded-xl bg-red-50 px-4 text-red-600 transition hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400">
              <Trash2 size={20} />
            </button>
          )}
          <button onClick={save} className="btn-primary flex-1"><Check size={18} strokeWidth={2.5} /> Save</button>
        </div>
      </div>
    </div>
  );
};

export default TodoEditor;
