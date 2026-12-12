import React from 'react';
import { Check, Star, Bell, Repeat, ListChecks, StickyNote, ChevronRight, ListTodo, Plus, AlertCircle, Trash2, GripVertical, Timer, Image as ImageIcon } from 'lucide-react';
import { Todo } from '../types';
import { friendlyDate, friendlyTime, isOverdue, isRepeating, PRIORITY_STYLE, compareTodos, todayStr } from '../services/todoService';

interface RowProps {
  todo: Todo;
  onToggle: (t: Todo) => void;
  onOpen: (t: Todo) => void;
  onStar?: (t: Todo) => void;
  showList?: boolean;
  showDate?: boolean;
  ghost?: boolean; // a future repeat shown on the calendar
  onDelete?: (t: Todo) => void;      // enables swipe left to delete (swipe right always completes)
  onDragStart?: (e: React.PointerEvent) => void; // shows a grip to drag the row
  dragging?: boolean;
}

const SWIPE_AT = 84;

export const TodoRow: React.FC<RowProps> = ({ todo: t, onToggle, onOpen, onStar, showList = true, showDate = true, ghost, onDelete, onDragStart, dragging }) => {
  const today = todayStr();
  const overdue = isOverdue(t, today);
  const pr = t.priority && t.priority !== 'none' ? PRIORITY_STYLE[t.priority] : null;
  const subDone = t.subtasks?.filter(s => s.done).length || 0;
  const subTotal = t.subtasks?.length || 0;
  const focusMin = (t.focus || []).reduce((m, f) => m + f.minutes, 0);

  // Swipe right to finish, left to delete. Vertical moves are left to the page scroll.
  const [dx, setDx] = React.useState(0);
  const g = React.useRef<{ x: number; y: number; dir: '' | 'h' | 'v'; id: number } | null>(null);
  const swallowClick = React.useRef(false);
  const canSwipe = !ghost;
  const down = (e: React.PointerEvent) => {
    if (!canSwipe || (e.target as HTMLElement).closest('[data-nodrag]')) return;
    g.current = { x: e.clientX, y: e.clientY, dir: '', id: e.pointerId };
  };
  const move = (e: React.PointerEvent) => {
    const s = g.current; if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.dir) {
      if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.3) { s.dir = 'h'; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
      else if (Math.abs(my) > 10) s.dir = 'v';
    }
    if (s.dir === 'h') setDx(Math.max(onDelete ? -140 : 0, Math.min(140, mx)));
  };
  const up = () => {
    const s = g.current; g.current = null;
    if (s?.dir !== 'h') return;
    swallowClick.current = true; window.setTimeout(() => { swallowClick.current = false; }, 50);
    if (dx > SWIPE_AT) onToggle(t);
    else if (dx < -SWIPE_AT && onDelete) onDelete(t);
    setDx(0);
  };

  return (
    <li className={`relative overflow-hidden rounded-xl ${ghost ? 'opacity-55' : ''} ${dragging ? 'z-10 bg-white shadow-xl ring-1 ring-primary/30 dark:bg-card' : ''}`}>
      {dx !== 0 && (
        <div aria-hidden className={`absolute inset-0 flex items-center px-5 text-white ${dx > 0 ? 'justify-start bg-emerald-500' : 'justify-end bg-rose-500'}`}>
          {dx > 0 ? <Check size={20} strokeWidth={3} className={dx > SWIPE_AT ? 'scale-125 transition' : 'transition'} /> : <Trash2 size={20} className={dx < -SWIPE_AT ? 'scale-125 transition' : 'transition'} />}
        </div>
      )}
      <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { g.current = null; setDx(0); }}
        onClickCapture={e => { if (swallowClick.current) { e.stopPropagation(); e.preventDefault(); } }}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, touchAction: 'pan-y' }}
        className={`group relative flex items-start gap-3 px-3 py-2.5 transition-colors ${dx ? '' : 'transition-transform duration-200'} bg-white hover:bg-slate-50 dark:bg-card dark:hover:bg-white/[0.03] ${dx ? 'rounded-xl' : ''}`}>
        <button onClick={() => !ghost && onToggle(t)} disabled={ghost} aria-label={t.done ? `Mark ${t.title} not done` : `Mark ${t.title} done`}
          className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${t.done ? 'done-pop border-emerald-500 bg-emerald-500 text-white' : pr ? `${pr.ring} hover:bg-slate-100 dark:hover:bg-white/10` : 'border-slate-300 hover:border-primary dark:border-white/25'}`}>
          {t.done && <Check size={13} strokeWidth={3.5} />}
        </button>
        <button onClick={() => onOpen(t)} className="min-w-0 flex-1 text-left">
          <p className={`text-[15px] font-medium leading-snug ${t.done ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-900 dark:text-white'}`}>{t.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold">
            {showDate && t.dueDate && (
              <span className={overdue ? 'text-rose-600 dark:text-rose-400' : t.dueDate === today ? 'text-primary dark:text-primary-400' : 'text-slate-500 dark:text-slate-400'}>
                {overdue && <AlertCircle size={11} className="-mt-px mr-0.5 inline" />}{friendlyDate(t.dueDate, today)}{t.time ? `, ${friendlyTime(t.time)}` : ''}
              </span>
            )}
            {!showDate && t.time && <span className={overdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}>{friendlyTime(t.time)}</span>}
            {t.remind && !t.done && <Bell size={11} className="text-slate-400" aria-label="Reminder on" />}
            {isRepeating(t) && <Repeat size={11} className="text-slate-400" aria-label="Repeats" />}
            {subTotal > 0 && <span className="inline-flex items-center gap-0.5 text-slate-500 dark:text-slate-400"><ListChecks size={11} />{subDone}/{subTotal}</span>}
            {t.notes && <StickyNote size={11} className="text-slate-400" aria-label="Has notes" />}
            {(t.photos?.length || 0) > 0 && <span className="inline-flex items-center gap-0.5 text-slate-500 dark:text-slate-400"><ImageIcon size={11} />{t.photos!.length}</span>}
            {focusMin > 0 && <span className="inline-flex items-center gap-0.5 text-slate-500 dark:text-slate-400"><Timer size={11} />{focusMin}m</span>}
            {pr && <span className={`inline-flex items-center gap-1 ${pr.text}`}><span className={`h-1.5 w-1.5 rounded-full ${pr.dot}`} />{pr.label}</span>}
            {showList && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">{t.list}</span>}
          </div>
        </button>
        {onStar && (
          <button onClick={() => onStar(t)} aria-label={t.starred ? 'Unstar' : 'Star'} className="-mr-1 rounded-lg p-1 text-slate-300 transition hover:text-amber-400 active:scale-90 dark:text-slate-600">
            <Star size={18} className={t.starred ? 'fill-amber-400 text-amber-400' : ''} />
          </button>
        )}
        {onDragStart && (
          <span data-nodrag onPointerDown={onDragStart} aria-label="Drag to reorder" role="button"
            className="-mr-1.5 cursor-grab touch-none rounded-lg p-1 text-slate-300 active:cursor-grabbing dark:text-slate-600"><GripVertical size={18} /></span>
        )}
      </div>
    </li>
  );
};

interface CardProps {
  todos: Todo[];
  onOpenPage: () => void;
  onToggle: (t: Todo) => void;
  onOpen: (t: Todo) => void;
  onQuickAdd: (text: string) => void;
  onDelete?: (t: Todo) => void;
}

// The to-do card on the home screen: today's and overdue tasks, tick them off or add one.
export const HomeTodoCard: React.FC<CardProps> = ({ todos, onOpenPage, onToggle, onOpen, onQuickAdd, onDelete }) => {
  const today = todayStr();
  const open = todos.filter(t => !t.done);
  const overdue = open.filter(t => t.dueDate && t.dueDate < today).length;
  const dueToday = open.filter(t => t.dueDate === today);
  const doneToday = todos.filter(t => (t.done && t.doneAt && new Date(t.doneAt).toDateString() === new Date().toDateString()) || t.history?.includes(today)).length;
  const shown = open.filter(t => t.dueDate && t.dueDate <= today).sort(compareTodos).slice(0, 4);
  const [draft, setDraft] = React.useState('');
  const submit = () => { if (draft.trim()) { onQuickAdd(draft); setDraft(''); } };

  const summary = overdue
    ? `${dueToday.length} due today · ${overdue} overdue`
    : dueToday.length ? `${dueToday.length} due today${doneToday ? ` · ${doneToday} done` : ''}`
    : open.length ? `${open.length} open task${open.length > 1 ? 's' : ''}` : doneToday ? `${doneToday} done today` : 'Plan your tasks';

  return (
    <section className="surface overflow-hidden">
      <button onClick={onOpenPage} className="flex w-full items-center gap-3 px-4 pt-3.5 pb-2 text-left">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md shadow-indigo-500/25"><ListTodo size={18} /></div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 dark:text-white">To-do list</p>
          <p className={`text-[11px] font-semibold ${overdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{summary}</p>
        </div>
        <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-fuchsia-500 py-1.5 pl-3 pr-2 text-xs font-bold text-white shadow-md shadow-indigo-500/30 transition active:scale-95">Open <ChevronRight size={15} strokeWidth={2.75} /></span>
      </button>
      {shown.length > 0 && (
        <ul className="px-1.5">
          {shown.map(t => <TodoRow key={t.id} todo={t} onToggle={onToggle} onOpen={onOpen} onDelete={onDelete} />)}
        </ul>
      )}
      {open.filter(t => t.dueDate && t.dueDate <= today).length > shown.length && (
        <button onClick={onOpenPage} className="w-full px-4 pb-1 text-left text-xs font-semibold text-slate-400 hover:text-primary">
          +{open.filter(t => t.dueDate && t.dueDate <= today).length - shown.length} more
        </button>
      )}
      <div className="flex items-center gap-2 border-t border-slate-100 px-3 py-2 dark:border-white/[0.06]">
        <Plus size={16} className="ml-1 text-slate-400" />
        <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') submit(); }}
          placeholder="Add a task for today…" aria-label="Quick add a task"
          className="min-w-0 flex-1 bg-transparent py-1.5 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400 dark:text-white" />
        {draft.trim() && <button onClick={submit} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white active:scale-95">Add</button>}
      </div>
    </section>
  );
};
