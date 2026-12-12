import React, { useMemo, useState, useEffect, useRef } from 'react';
import { ArrowLeft, Search, X, Plus, Star, Mic, ChevronLeft, ChevronRight, ChevronDown, Pencil, Trash2, CalendarDays, ListTodo, TrendingUp, Sparkles, Repeat, Flag, Clock, CheckCircle2, Flame, AlertCircle } from 'lucide-react';
import { Todo } from '../types';
import { TodoRow } from './TodoRow';
import { todayStr, addDays, parseDate, compareTodos, friendlyDate, friendlyTime, isOverdue, occurrencesBetween, completionDates, parseQuickAdd, REPEAT_LABEL, PRIORITY_STYLE } from '../services/todoService';
import { toLocalDateString } from '../services/storageService';

type View = 'tasks' | 'calendar' | 'progress';
type Filter = { kind: 'all' } | { kind: 'starred' } | { kind: 'list'; name: string };

interface Props {
  todos: Todo[];
  lists: string[];
  addSignal: number; // bumps when the bottom-bar + is tapped on this page
  onBack: () => void;
  onToggle: (t: Todo) => void;
  onSave: (t: Todo) => void;
  onEdit: (t: Partial<Todo>) => void;
  onQuickAdd: (text: string, defaults: Partial<Todo>) => void;
  onClearCompleted: (ids: string[]) => void;
  onNewList: () => string | null;
  onRenameList: (from: string) => void;
  onDeleteList: (name: string) => void;
}

// Voice input where the browser has it (Chrome on Android, Safari).
const SpeechRecognitionCtor: any = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;

const Section: React.FC<{ title: string; count: number; tone?: string; children: React.ReactNode; collapsible?: boolean; defaultOpen?: boolean; action?: React.ReactNode }> = ({ title, count, tone, children, collapsible, defaultOpen = true, action }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="surface row-in overflow-hidden">
      <div className="flex items-center gap-2 px-4 pt-3 pb-1">
        <button disabled={!collapsible} onClick={() => setOpen(o => !o)} className="flex flex-1 items-center gap-2 text-left">
          <h3 className={`text-[13px] font-bold uppercase tracking-wider ${tone || 'text-slate-500 dark:text-slate-400'}`}>{title}</h3>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">{count}</span>
          {collapsible && <ChevronDown size={15} className={`text-slate-400 transition ${open ? '' : '-rotate-90'}`} />}
        </button>
        {action}
      </div>
      {open && <ul className="p-1.5 pt-0">{children}</ul>}
    </section>
  );
};

const TodoScreen: React.FC<Props> = ({ todos, lists, addSignal, onBack, onToggle, onSave, onEdit, onQuickAdd, onClearCompleted, onNewList, onRenameList, onDeleteList }) => {
  const [view, setView] = useState<View>('tasks');
  const [filter, setFilter] = useState<Filter>({ kind: 'all' });
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const [calMode, setCalMode] = useState<'month' | 'week'>('month');
  const [selDay, setSelDay] = useState(todayStr());
  const [cursor, setCursor] = useState(todayStr()); // any day inside the month/week shown
  const inputRef = useRef<HTMLInputElement>(null);
  const today = todayStr();

  const defaults = (): Partial<Todo> => ({
    list: filter.kind === 'list' ? filter.name : lists[0] || 'Personal',
    starred: filter.kind === 'starred' || undefined,
    ...(view === 'calendar' ? { dueDate: selDay } : {}),
  });

  // The bottom-bar + opens a new task with the current list (and day, on the calendar).
  const firstSignal = useRef(addSignal);
  useEffect(() => { if (addSignal !== firstSignal.current) onEdit(defaults()); /* eslint-disable-next-line */ }, [addSignal]);

  const toggleStar = (t: Todo) => onSave({ ...t, starred: !t.starred });
  const listCount = (name: string) => todos.filter(t => !t.done && t.list === name).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return todos.filter(t => {
      if (filter.kind === 'starred' && !t.starred) return false;
      if (filter.kind === 'list' && t.list !== filter.name) return false;
      if (q && !(`${t.title} ${t.notes || ''} ${t.list} ${(t.subtasks || []).map(s => s.title).join(' ')}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [todos, filter, query]);

  const open = visible.filter(t => !t.done).sort(compareTodos);
  const weekEnd = addDays(today, 7);
  const groups = [
    { key: 'overdue', title: 'Overdue', tone: 'text-rose-600 dark:text-rose-400', items: open.filter(t => isOverdue(t, today)) },
    { key: 'today', title: 'Today', tone: 'text-primary dark:text-primary-400', items: open.filter(t => t.dueDate === today && !isOverdue(t, today)) },
    { key: 'tomorrow', title: 'Tomorrow', items: open.filter(t => t.dueDate === addDays(today, 1)) },
    { key: 'week', title: 'Next 7 days', items: open.filter(t => t.dueDate && t.dueDate > addDays(today, 1) && t.dueDate <= weekEnd) },
    { key: 'later', title: 'Later', items: open.filter(t => t.dueDate && t.dueDate > weekEnd) },
    { key: 'nodate', title: 'No date', items: open.filter(t => !t.dueDate) },
  ];
  const completed = visible.filter(t => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));

  const preview = draft.trim() ? parseQuickAdd(draft, lists) : null;
  const submit = () => {
    if (!draft.trim()) return;
    onQuickAdd(draft, defaults());
    setDraft('');
  };

  // ---- Voice add ----
  const [voiceLang, setVoiceLang] = useState(() => localStorage.getItem('lc_voice_lang') || 'en-IN');
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [interim, setInterim] = useState('');
  const recRef = useRef<any>(null);
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  const keyboardTip = isIOS ? 'Tap the box, then the 🎤 on your keyboard to speak instead.' : 'Tap the box, then the 🎤 on your keyboard (Gboard) to speak instead.';
  const say = (msg: string) => { setVoiceNote(msg); window.clearTimeout((say as any).t); (say as any).t = window.setTimeout(() => setVoiceNote(null), 9000); };
  const toggleLang = () => { const next = voiceLang === 'te-IN' ? 'en-IN' : 'te-IN'; setVoiceLang(next); localStorage.setItem('lc_voice_lang', next); };

  const listen = async () => {
    if (listening) { recRef.current?.stop(); return; }
    setVoiceNote(null);
    if (!SpeechRecognitionCtor) { say(`Voice input isn't supported in this browser. ${keyboardTip}`); inputRef.current?.focus(); return; }
    if (!window.isSecureContext) { say('Voice input needs the https:// site.'); return; }
    // Ask for the microphone first, so the permission prompt shows and a "blocked" state is clear.
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(t => t.stop());
      } catch (e: any) {
        const blocked = e?.name === 'NotAllowedError' || e?.name === 'SecurityError';
        say(blocked
          ? (isIOS ? 'Microphone is blocked. Allow it in Settings → Safari → Microphone (or aA → Website Settings), then try again.' : 'Microphone is blocked. Tap the 🔒 next to the address → Permissions → Microphone → Allow, then try again.')
          : `Couldn't open the microphone (${e?.name || 'error'}). ${keyboardTip}`);
        return;
      }
    }
    const rec = new SpeechRecognitionCtor();
    recRef.current = rec;
    rec.lang = voiceLang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let heard = '';
    let failed = false;
    rec.onresult = (e: any) => {
      let finalText = '', live = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript; else live += r[0].transcript;
      }
      if (finalText) heard = finalText.trim();
      setInterim((heard ? heard + ' ' : '') + live);
    };
    rec.onerror = (e: any) => {
      failed = true;
      const code = e?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        say(isIOS && standalone
          ? `iPhone doesn't allow voice input inside the home-screen app. Open the1243.com in Safari to use 🎤, or: ${keyboardTip}`
          : `Voice input was blocked by the browser. ${keyboardTip}`);
      } else if (code === 'no-speech') say("Didn't hear anything. Tap 🎤 and speak right away.");
      else if (code === 'audio-capture') say(`No microphone found. ${keyboardTip}`);
      else if (code === 'network') say(`Voice input needs internet. ${keyboardTip}`);
      else if (code === 'language-not-supported') say(`${voiceLang === 'te-IN' ? 'Telugu' : 'This language'} isn't available here. Switch to EN and try again.`);
      else if (code !== 'aborted') say(`Voice input failed (${code || 'unknown'}). ${keyboardTip}`);
    };
    rec.onend = () => {
      window.clearTimeout(stopTimer);
      setListening(false);
      setInterim('');
      recRef.current = null;
      if (heard) { setDraft(d => (d.trim() ? `${d.trim()} ${heard}` : heard)); inputRef.current?.focus(); }
      else if (!failed) say("Didn't catch that. Tap 🎤 and try again.");
    };
    const stopTimer = window.setTimeout(() => { try { rec.stop(); } catch { /* already stopped */ } }, 15000);
    try { rec.start(); setListening(true); }
    catch (e: any) { window.clearTimeout(stopTimer); setListening(false); say(`Couldn't start voice input. ${keyboardTip}`); }
  };
  useEffect(() => () => { try { recRef.current?.abort(); } catch { /* ignore */ } }, []);

  const activeList = filter.kind === 'list' ? filter.name : null;
  const chipCls = (on: boolean) => `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${on ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-white/[0.04] dark:text-slate-300 dark:ring-white/10'}`;

  const openCount = todos.filter(t => !t.done).length;
  const overdueCount = todos.filter(t => isOverdue(t, today)).length;

  return (
    <div className="space-y-4">
      {/* Title row */}
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back to Today" className="icon-btn"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-bold tracking-tight text-slate-900 dark:text-white">To-do list</h1>
          <p className={`text-xs font-semibold ${overdueCount ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
            {openCount ? `${openCount} open${overdueCount ? ` · ${overdueCount} overdue` : ''}` : 'All clear'}
          </p>
        </div>
        {view === 'tasks' && (
          <button onClick={() => { setSearching(s => !s); setQuery(''); }} aria-label="Search tasks" className="icon-btn">{searching ? <X size={20} /> : <Search size={20} />}</button>
        )}
      </div>

      {/* View switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/60 p-1 dark:bg-white/[0.05]">
        {([['tasks', 'Tasks', ListTodo], ['calendar', 'Calendar', CalendarDays], ['progress', 'Progress', TrendingUp]] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => setView(id)} aria-pressed={view === id}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${view === id ? 'bg-white text-slate-900 shadow-sm dark:bg-card dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {view === 'tasks' && (
        <>
          {searching && (
            <div className="relative">
              <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search tasks, notes, sub-tasks" className="field !pl-11" />
            </div>
          )}

          {/* Lists */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
            <button onClick={() => setFilter({ kind: 'all' })} className={chipCls(filter.kind === 'all')}>All <span className="opacity-60">{openCount}</span></button>
            <button onClick={() => setFilter({ kind: 'starred' })} className={chipCls(filter.kind === 'starred')}><Star size={13} className={filter.kind === 'starred' ? '' : 'text-amber-400'} /> Starred</button>
            {lists.map(l => (
              <button key={l} onClick={() => setFilter({ kind: 'list', name: l })} className={chipCls(activeList === l)}>{l} {listCount(l) > 0 && <span className="opacity-60">{listCount(l)}</span>}</button>
            ))}
            <button onClick={() => { const n = onNewList(); if (n) setFilter({ kind: 'list', name: n }); }} aria-label="New list" className={chipCls(false)}><Plus size={14} /> List</button>
          </div>
          {activeList && (
            <div className="-mt-1 flex items-center gap-2 px-1 text-xs">
              <span className="flex-1 font-semibold text-slate-400">{listCount(activeList)} open in {activeList}</span>
              <button onClick={() => onRenameList(activeList)} className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-primary dark:text-slate-400"><Pencil size={12} /> Rename</button>
              <button onClick={() => { onDeleteList(activeList); setFilter({ kind: 'all' }); }} className="inline-flex items-center gap-1 font-semibold text-red-500"><Trash2 size={12} /> Delete list</button>
            </div>
          )}

          {/* Smart quick add */}
          <div className="surface p-2">
            <div className="flex items-center gap-2">
              <Sparkles size={17} className="ml-2 shrink-0 text-primary dark:text-primary-400" />
              <input ref={inputRef} value={listening ? interim || draft : draft} readOnly={listening} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') submit(); }}
                placeholder={listening ? 'Listening… speak now' : 'Add a task… try "Call amma 6pm"'} aria-label="Add a task"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400 dark:text-white" />
              <button onClick={toggleLang} aria-label={`Voice language: ${voiceLang === 'te-IN' ? 'Telugu' : 'English'}. Tap to switch.`}
                className="rounded-lg px-1.5 py-1 text-[10px] font-bold text-slate-400 ring-1 ring-slate-200 hover:text-primary dark:ring-white/10">{voiceLang === 'te-IN' ? 'తె' : 'EN'}</button>
              <button onClick={listen} aria-label={listening ? 'Stop listening' : 'Add by voice'} aria-pressed={listening}
                className={`icon-btn ${listening ? '!bg-rose-500 !text-white animate-pulse' : ''}`}><Mic size={18} /></button>
              <button onClick={submit} disabled={!draft.trim()} aria-label="Add task" className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white transition active:scale-90 disabled:opacity-40"><Plus size={20} strokeWidth={2.5} /></button>
            </div>
            {voiceNote && (
              <p role="alert" className="mx-2 mt-1.5 mb-1 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                <Mic size={13} className="mt-0.5 shrink-0" /><span className="flex-1">{voiceNote}</span>
                <button onClick={() => setVoiceNote(null)} aria-label="Dismiss" className="shrink-0 opacity-60 hover:opacity-100"><X size={13} /></button>
              </p>
            )}
            {preview && !listening && (preview.dueDate || preview.time || preview.repeat || preview.priority || preview.list || preview.starred) && (
              <div className="flex flex-wrap gap-1.5 px-2 pt-1.5 pb-1 text-[11px] font-semibold">
                {preview.dueDate && <span className="inline-flex items-center gap-1 rounded-md bg-primary-50 px-2 py-0.5 text-primary dark:bg-primary/15 dark:text-primary-400"><CalendarDays size={11} />{friendlyDate(preview.dueDate, today)}</span>}
                {preview.time && <span className="inline-flex items-center gap-1 rounded-md bg-primary-50 px-2 py-0.5 text-primary dark:bg-primary/15 dark:text-primary-400"><Clock size={11} />{friendlyTime(preview.time)} · reminder</span>}
                {preview.repeat && <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><Repeat size={11} />{REPEAT_LABEL[preview.repeat]}</span>}
                {preview.priority && preview.priority !== 'none' && <span className={`inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 dark:bg-white/[0.06] ${PRIORITY_STYLE[preview.priority].text}`}><Flag size={11} />{PRIORITY_STYLE[preview.priority].label}</span>}
                {preview.list && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">#{preview.list}</span>}
                {preview.starred && <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300"><Star size={11} />Starred</span>}
              </div>
            )}
          </div>

          {groups.every(g => g.items.length === 0) && completed.length === 0 ? (
            <div className="surface flex flex-col items-center px-6 py-12 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400"><ListTodo size={26} /></div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{query ? 'Nothing matches' : 'No tasks here yet'}</h2>
              <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">{query ? 'Try another word.' : 'Type above, or tap + below. Try “Call amma tomorrow 6pm” or “Gym every weekday 7am”.'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {groups.filter(g => g.items.length).map(g => (
                <Section key={g.key} title={g.title} count={g.items.length} tone={g.tone}>
                  {g.items.map(t => <TodoRow key={t.id} todo={t} onToggle={onToggle} onOpen={onEdit} onStar={toggleStar} showList={filter.kind !== 'list'} showDate={!['today', 'tomorrow'].includes(g.key)} />)}
                </Section>
              ))}
              {completed.length > 0 && (
                <Section title="Completed" count={completed.length} collapsible defaultOpen={false}
                  action={<button onClick={() => { if (confirm(`Clear ${completed.length} completed task${completed.length > 1 ? 's' : ''}?`)) onClearCompleted(completed.map(t => t.id)); }} className="text-xs font-semibold text-slate-400 hover:text-red-500">Clear</button>}>
                  {completed.map(t => <TodoRow key={t.id} todo={t} onToggle={onToggle} onOpen={onEdit} showList={filter.kind !== 'list'} />)}
                </Section>
              )}
            </div>
          )}
        </>
      )}

      {view === 'calendar' && (
        <CalendarView todos={todos} calMode={calMode} setCalMode={setCalMode} selDay={selDay} setSelDay={setSelDay} cursor={cursor} setCursor={setCursor}
          onToggle={onToggle} onEdit={onEdit} onStar={toggleStar} onAdd={() => onEdit({ ...defaults(), dueDate: selDay })} />
      )}

      {view === 'progress' && <ProgressView todos={todos} lists={lists} />}
    </div>
  );
};

// ---------- Calendar ----------
const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const CalendarView: React.FC<{
  todos: Todo[]; calMode: 'month' | 'week'; setCalMode: (m: 'month' | 'week') => void;
  selDay: string; setSelDay: (d: string) => void; cursor: string; setCursor: (d: string) => void;
  onToggle: (t: Todo) => void; onEdit: (t: Partial<Todo>) => void; onStar: (t: Todo) => void; onAdd: () => void;
}> = ({ todos, calMode, setCalMode, selDay, setSelDay, cursor, setCursor, onToggle, onEdit, onStar, onAdd }) => {
  const today = todayStr();
  const c = parseDate(cursor);
  let days: string[];
  if (calMode === 'month') {
    const first = new Date(c.getFullYear(), c.getMonth(), 1);
    const start = addDays(toLocalDateString(first), -first.getDay());
    days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
    if (parseDate(days[35]).getMonth() !== c.getMonth()) days = days.slice(0, 35);
  } else {
    const start = addDays(cursor, -c.getDay());
    days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }
  const from = days[0], to = days[days.length - 1];

  // Map each day to its tasks, including future repeats of repeating tasks.
  const byDay = useMemo(() => {
    const m = new Map<string, { t: Todo; ghost: boolean }[]>();
    todos.forEach(t => {
      occurrencesBetween(t, from, to).forEach((d, i) => {
        const arr = m.get(d) || [];
        arr.push({ t, ghost: i > 0 || d !== t.dueDate });
        m.set(d, arr);
      });
      if (t.done && t.doneAt && !t.dueDate) {
        const d = toLocalDateString(new Date(t.doneAt));
        if (d >= from && d <= to) m.set(d, [...(m.get(d) || []), { t, ghost: false }]);
      }
    });
    return m;
  }, [todos, from, to]);
  const doneOn = useMemo(() => {
    const s = new Map<string, number>();
    completionDates(todos).forEach(d => s.set(d, (s.get(d) || 0) + 1));
    return s;
  }, [todos]);

  const shift = (n: number) => {
    if (calMode === 'month') { const d = new Date(c.getFullYear(), c.getMonth() + n, 1); setCursor(toLocalDateString(d)); }
    else setCursor(addDays(cursor, 7 * n));
  };
  const title = calMode === 'month'
    ? c.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : `${parseDate(from).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${parseDate(to).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  const dayItems = (byDay.get(selDay) || []).sort((a, b) => compareTodos(a.t, b.t));
  const doneCount = doneOn.get(selDay) || 0;

  return (
    <div className="space-y-3">
      <div className="surface p-3">
        <div className="mb-2 flex items-center gap-1">
          <button onClick={() => shift(-1)} aria-label="Previous" className="icon-btn"><ChevronLeft size={18} /></button>
          <h3 className="flex-1 text-center text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          <button onClick={() => shift(1)} aria-label="Next" className="icon-btn"><ChevronRight size={18} /></button>
        </div>
        <div className="mb-2 flex justify-center gap-1.5">
          {(['week', 'month'] as const).map(m => (
            <button key={m} onClick={() => { setCalMode(m); setCursor(selDay); }} className={`rounded-full px-3 py-1 text-[11px] font-bold ${calMode === m ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400'}`}>{m === 'week' ? 'Week' : 'Month'}</button>
          ))}
          <button onClick={() => { setSelDay(today); setCursor(today); }} className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">Today</button>
        </div>
        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">{WD.map((w, i) => <span key={i} className="py-1">{w}</span>)}</div>
        <div className="grid grid-cols-7 gap-y-1">
          {days.map(d => {
            const items = byDay.get(d) || [];
            const openN = items.filter(x => !x.t.done).length;
            const inMonth = calMode === 'week' || parseDate(d).getMonth() === c.getMonth();
            const sel = d === selDay, isToday = d === today;
            const late = items.some(x => !x.ghost && isOverdue(x.t, today));
            return (
              <button key={d} onClick={() => setSelDay(d)} aria-label={`${friendlyDate(d, today)}, ${openN} task${openN === 1 ? '' : 's'}`} aria-pressed={sel}
                className={`mx-auto flex ${calMode === 'week' ? 'h-14' : 'h-11'} w-full max-w-[3rem] flex-col items-center justify-center rounded-xl transition ${sel ? 'bg-primary text-white shadow-md shadow-primary/30' : isToday ? 'bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400' : inMonth ? 'text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/[0.06]' : 'text-slate-300 dark:text-slate-600'}`}>
                <span className="text-sm font-bold tabular-nums">{parseDate(d).getDate()}</span>
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {openN > 0 && <span className={`h-1.5 w-1.5 rounded-full ${sel ? 'bg-white' : late ? 'bg-rose-500' : 'bg-primary'}`} />}
                  {openN > 1 && <span className={`h-1.5 w-1.5 rounded-full ${sel ? 'bg-white/70' : late ? 'bg-rose-400' : 'bg-primary/60'}`} />}
                  {(doneOn.get(d) || 0) > 0 && <span className={`h-1.5 w-1.5 rounded-full ${sel ? 'bg-emerald-200' : 'bg-emerald-500'}`} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <section className="surface overflow-hidden">
        <div className="flex items-center gap-2 px-4 pt-3 pb-1">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{parseDate(selDay).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <p className="text-[11px] font-semibold text-slate-400">{dayItems.filter(x => !x.t.done).length} to do{doneCount ? ` · ${doneCount} done` : ''}</p>
          </div>
          <button onClick={onAdd} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary dark:bg-primary/15 dark:text-primary-400"><Plus size={14} strokeWidth={2.5} /> Add</button>
        </div>
        {dayItems.length ? (
          <ul className="p-1.5 pt-0">{dayItems.map(({ t, ghost }) => <TodoRow key={`${t.id}-${ghost}`} todo={ghost ? { ...t, done: false } : t} ghost={ghost} showDate={false} onToggle={onToggle} onOpen={onEdit} onStar={ghost ? undefined : onStar} />)}</ul>
        ) : <p className="px-4 pb-4 pt-1 text-sm text-slate-400">Nothing planned. Tap Add to plan this day.</p>}
      </section>
    </div>
  );
};

// ---------- Progress ----------
const ProgressView: React.FC<{ todos: Todo[]; lists: string[] }> = ({ todos, lists }) => {
  const today = todayStr();
  const dates = completionDates(todos);
  const count = new Map<string, number>();
  dates.forEach(d => count.set(d, (count.get(d) || 0) + 1));
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const max = Math.max(1, ...last7.map(d => count.get(d) || 0));
  const week = last7.reduce((s, d) => s + (count.get(d) || 0), 0);
  let streak = 0;
  for (let d = count.get(today) ? today : addDays(today, -1); count.get(d); d = addDays(d, -1)) streak++;
  const open = todos.filter(t => !t.done);
  const overdue = open.filter(t => isOverdue(t, today)).length;
  const oneOff = todos.filter(t => !t.repeat || t.repeat === 'none');
  const rate = oneOff.length ? Math.round((oneOff.filter(t => t.done).length / oneOff.length) * 100) : 0;
  const byList = [...new Set([...lists, ...todos.map(t => t.list)])].map(l => {
    const items = todos.filter(t => t.list === l);
    return { name: l, total: items.length, done: items.filter(t => t.done).length, open: items.filter(t => !t.done).length };
  }).filter(x => x.total > 0);

  const tiles = [
    { label: 'Done this week', value: week, icon: CheckCircle2, tone: 'text-emerald-500' },
    { label: 'Day streak', value: streak, icon: Flame, tone: 'text-amber-500' },
    { label: 'Open', value: open.length, icon: ListTodo, tone: 'text-primary dark:text-primary-400' },
    { label: 'Overdue', value: overdue, icon: AlertCircle, tone: 'text-rose-500' },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {tiles.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="surface p-4">
            <Icon size={18} className={tone} />
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{value}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
          </div>
        ))}
      </div>

      <section className="surface p-4">
        <h3 className="section-title">Last 7 days</h3>
        <div className="mt-4 flex h-32 items-end gap-2">
          {last7.map(d => {
            const n = count.get(d) || 0;
            return (
              <div key={d} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[10px] font-bold tabular-nums text-slate-500 dark:text-slate-400">{n || ''}</span>
                <div className={`w-full rounded-t-lg transition-all ${d === today ? 'bg-primary' : 'bg-primary/35 dark:bg-primary/45'}`} style={{ height: `${Math.max(4, (n / max) * 88)}px` }} />
                <span className={`text-[10px] font-semibold ${d === today ? 'text-primary dark:text-primary-400' : 'text-slate-400'}`}>{parseDate(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="surface p-4">
        <div className="flex items-baseline justify-between">
          <h3 className="section-title">Completion</h3>
          <span className="text-sm font-bold text-slate-900 dark:text-white">{rate}%</span>
        </div>
        <p className="mt-0.5 text-xs text-slate-400">One-off tasks finished out of all you have added</p>
        <div className="mt-4 space-y-3">
          {byList.length ? byList.map(l => (
            <div key={l.name}>
              <div className="mb-1 flex justify-between text-xs font-semibold"><span className="text-slate-700 dark:text-slate-200">{l.name}</span><span className="text-slate-400">{l.done}/{l.total} done · {l.open} open</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-primary-600 to-secondary" style={{ width: `${l.total ? (l.done / l.total) * 100 : 0}%` }} /></div>
            </div>
          )) : <p className="text-sm text-slate-400">Add a few tasks to see your progress here.</p>}
        </div>
      </section>
    </div>
  );
};

export default TodoScreen;
