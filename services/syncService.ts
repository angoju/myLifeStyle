import { supabase } from './supabaseClient';
import { DailyLog, Habit, Todo, User } from '../types';
import { readUserBlob, writeUserBlob, setWriteListener, getUsers, UserDataKey } from './storageService';

// Keeps each account's data in Supabase (table user_data, one row per user) and uses
// localStorage as a fast offline cache. Writes are pushed shortly after they happen;
// the latest copy is pulled on sign-in and whenever the app comes back to the foreground.

type Blob = Partial<Record<UserDataKey, unknown>>;
export type SyncStatus = 'idle' | 'syncing' | 'saved' | 'offline' | 'error';

const PUSH_DELAY_MS = 1200;
const dirtyKey = (uid: string) => `lc_${uid}_dirty`;

let activeUid: string | null = null;
let activeUser: User | null = null;
// False until this session has read the cloud copy. Until then a push would overwrite changes
// made on other devices, so we pull and merge first (e.g. when the app was opened offline).
let pulled = false;
let pushTimer: number | null = null;
let statusListener: ((s: SyncStatus) => void) | null = null;

const setStatus = (s: SyncStatus) => statusListener?.(s);
// Called when a delayed first sync finishes, so the screens can reload merged data.
let syncedListener: (() => void) | null = null;
export const onLateSync = (fn: (() => void) | null) => { syncedListener = fn; };
export const onSyncStatus = (fn: ((s: SyncStatus) => void) | null) => { statusListener = fn; };

const isDirty = (uid: string) => localStorage.getItem(dirtyKey(uid)) === '1';
const setDirty = (uid: string, v: boolean) => {
  try { v ? localStorage.setItem(dirtyKey(uid), '1') : localStorage.removeItem(dirtyKey(uid)); } catch {}
};

const logKey = (l: DailyLog) => l.id ? `id:${l.id}` : `${l.habitId}|${l.date}`;

// Combines two copies of a user's data. Logs are unioned (the newer entry wins on clashes);
// habits are unioned by id with `preferred` winning; other parts come from `preferred` when set.
export const mergeBlobs = (preferred: Blob, other: Blob): Blob => {
  const out: Blob = { ...other, ...Object.fromEntries(Object.entries(preferred).filter(([, v]) => v !== undefined && v !== null)) };

  const logs = new Map<string, DailyLog>();
  [...((other.logs as DailyLog[]) || []), ...((preferred.logs as DailyLog[]) || [])].forEach(l => {
    const k = logKey(l);
    const prev = logs.get(k);
    if (!prev || (l.timestamp || 0) >= (prev.timestamp || 0)) logs.set(k, l);
  });
  out.logs = [...logs.values()];

  const habits = new Map<string, Habit>();
  ((other.habits as Habit[]) || []).forEach(h => habits.set(h.id, h));
  ((preferred.habits as Habit[]) || []).forEach(h => habits.set(h.id, h));
  out.habits = [...habits.values()];

  // To-dos: union by id, the most recently changed copy wins (deletes are kept as tombstones).
  // Left alone when neither side has them, e.g. before the todos column exists in the cloud.
  if (preferred.todos !== undefined || other.todos !== undefined) {
    const todos = new Map<string, Todo>();
    [...((other.todos as Todo[]) || []), ...((preferred.todos as Todo[]) || [])].forEach(t => {
      const prev = todos.get(t.id);
      if (!prev || (t.updatedAt || 0) >= (prev.updatedAt || 0)) todos.set(t.id, t);
    });
    out.todos = [...todos.values()];
  }

  const migs = new Set<string>([...((other.migrations as string[]) || []), ...((preferred.migrations as string[]) || [])]);
  out.migrations = [...migs];
  return out;
};

// The todos column is added by supabase/todos.sql. Until that has been run, sync everything
// else and keep to-dos on this device only.
let todosColumn = true;
const isMissingTodos = (e: { message?: string; code?: string } | null) => !!e && (e.code === '42703' || e.code === 'PGRST204' || /todos/.test(e.message || ''));

const fetchRemote = async (uid: string): Promise<Blob | null> => {
  const base = 'habits, logs, categories, settings, migrations';
  let { data, error } = await supabase!.from('user_data')
    .select(todosColumn ? `${base}, todos` : base)
    .eq('user_id', uid).maybeSingle();
  if (error && todosColumn && isMissingTodos(error)) {
    todosColumn = false;
    ({ data, error } = await supabase!.from('user_data').select(base).eq('user_id', uid).maybeSingle());
  }
  if (error) throw error;
  return data as Blob | null;
};

export const pushNow = async (uid = activeUid): Promise<boolean> => {
  if (!supabase || !uid) return false;
  if (!pulled && activeUser && uid === activeUid) { await startSync(activeUser); return pulled && !isDirty(uid); }
  if (pushTimer) { window.clearTimeout(pushTimer); pushTimer = null; }
  const blob = readUserBlob(uid);
  setStatus('syncing');
  const row: Record<string, unknown> = {
    user_id: uid,
    habits: blob.habits ?? [],
    logs: blob.logs ?? [],
    categories: blob.categories ?? null,
    settings: blob.settings ?? null,
    migrations: blob.migrations ?? [],
    updated_at: new Date().toISOString(),
  };
  if (todosColumn) row.todos = blob.todos ?? [];
  let { error } = await supabase.from('user_data').upsert(row);
  if (error && todosColumn && isMissingTodos(error)) {
    todosColumn = false;
    delete row.todos;
    ({ error } = await supabase.from('user_data').upsert(row));
  }
  if (error) {
    console.warn('Sync push failed:', error.message);
    setStatus(navigator.onLine ? 'error' : 'offline');
    scheduleRetry();
    return false;
  }
  retryDelay = RETRY_MIN_MS;
  if (uid === activeUid) setDirty(uid, false);
  setStatus('saved');
  return true;
};

// Offline mode: everything is saved on the phone first. When a push fails (no signal), try
// again with growing gaps, and right away when the phone comes back online.
const RETRY_MIN_MS = 15000, RETRY_MAX_MS = 5 * 60 * 1000;
let retryDelay = RETRY_MIN_MS;
let retryTimer: number | null = null;
function scheduleRetry() {
  if (retryTimer || !activeUid) return;
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    if (!navigator.onLine) return;
    if (activeUser && !pulled) startSync(activeUser).then(() => syncedListener?.());
    else if (activeUid && isDirty(activeUid)) pushNow();
  }, retryDelay);
  retryDelay = Math.min(RETRY_MAX_MS, retryDelay * 2);
}
const onOnline = () => {
  retryDelay = RETRY_MIN_MS;
  if (activeUser && !pulled) { startSync(activeUser).then(() => syncedListener?.()); return; }
  if (activeUid && isDirty(activeUid)) pushNow();
  else if (activeUid) setStatus('saved');
};
const onOffline = () => { if (activeUid) setStatus('offline'); };
if (typeof window !== 'undefined') {
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
}

// Changes saved on this device that haven't reached the cloud yet.
export const hasUnsyncedChanges = () => !!activeUid && isDirty(activeUid);

const todosDiffer = (a: Blob, b: Blob) => JSON.stringify(a.todos ?? []) !== JSON.stringify(b.todos ?? []);

const schedulePush = () => {
  if (!activeUid) return;
  setDirty(activeUid, true);
  if (pushTimer) window.clearTimeout(pushTimer);
  if (!navigator.onLine) { setStatus('offline'); return; } // sent by onOnline
  pushTimer = window.setTimeout(() => { pushNow(); }, PUSH_DELAY_MS);
};

// Data saved by the old browser-only login under the same email, if any.
const findLegacyBlob = (email: string): { blob: Blob; legacyId: string } | null => {
  // Every entry in lc_users comes from the old login (cloud accounts never write there).
  const legacy = getUsers().find(u => u.email?.toLowerCase() === email.toLowerCase());
  if (!legacy) return null;
  const blob = readUserBlob(legacy.id);
  return Object.keys(blob).length ? { blob, legacyId: legacy.id } : null;
};

// The old browser-only login stored passwords in plain text. Remove them once cloud login is in use.
export const scrubLegacyPasswords = () => {
  try {
    const users = getUsers();
    if (users.some(u => u.password !== undefined)) {
      localStorage.setItem('lc_users', JSON.stringify(users.map(({ password, ...rest }) => rest)));
    }
  } catch {}
};

// Brings the local cache up to date for this account. Call after sign-in, before reading data.
let inFlight: { uid: string; p: Promise<void> } | null = null;
export const startSync = (user: User): Promise<void> => {
  if (inFlight && inFlight.uid === user.id) return inFlight.p;
  const p = doStartSync(user).finally(() => { if (inFlight?.p === p) inFlight = null; });
  inFlight = { uid: user.id, p };
  return p;
};

const doStartSync = async (user: User): Promise<void> => {
  activeUid = user.id;
  activeUser = user;
  pulled = false;
  setWriteListener(schedulePush);
  if (!supabase) return;

  setStatus('syncing');
  const local = readUserBlob(user.id);
  let remote: Blob | null;
  try {
    remote = await fetchRemote(user.id);
  } catch (e: any) {
    console.warn('Sync pull failed:', e?.message || e);
    setStatus(navigator.onLine ? 'error' : 'offline');
    scheduleRetry();
    return; // keep working from the local cache; onOnline / the retry pulls again
  }
  pulled = true;

  if (!remote) {
    // First sign-in for this account: start from this browser's cache, plus data from the
    // old browser-only login with the same email.
    const legacy = findLegacyBlob(user.email);
    const seed = legacy ? mergeBlobs(local, legacy.blob) : local;
    writeUserBlob(user.id, seed);
    await pushNow(user.id);
    return;
  }

  // To-dos always merge with this device's copy (newest edit wins), so ones made before the
  // cloud had a todos column are kept and uploaded once it does.
  const merged = isDirty(user.id) ? mergeBlobs(local, remote) : mergeBlobs(remote, { todos: local.todos });
  writeUserBlob(user.id, merged);
  if (todosColumn && todosDiffer(merged, remote)) setDirty(user.id, true);
  if (isDirty(user.id)) await pushNow(user.id);
  else setStatus('saved');
};

// Pulls the latest copy (e.g. when the app returns to the foreground). Returns true if data changed.
export const refreshFromCloud = async (): Promise<boolean> => {
  if (supabase && activeUser && !pulled) { await startSync(activeUser); return pulled; }
  if (!supabase || !activeUid || isDirty(activeUid)) return false;
  try {
    const remote = await fetchRemote(activeUid);
    if (!remote) return false;
    const local = readUserBlob(activeUid);
    const before = JSON.stringify(local);
    const merged = mergeBlobs(remote, { todos: local.todos });
    writeUserBlob(activeUid, merged);
    if (todosColumn && todosDiffer(merged, remote)) schedulePush();
    return JSON.stringify(readUserBlob(activeUid)) !== before;
  } catch {
    return false;
  }
};

export const stopSync = async (opts: { flush: boolean }) => {
  if (opts.flush && activeUid && isDirty(activeUid)) await pushNow(activeUid);
  if (pushTimer) { window.clearTimeout(pushTimer); pushTimer = null; }
  if (retryTimer) { window.clearTimeout(retryTimer); retryTimer = null; }
  setWriteListener(null);
  activeUid = null;
  activeUser = null;
  pulled = false;
};

// After a backup is restored into the local cache: upload it now (or as soon as we're online).
export const saveRestoredData = async (uid: string) => {
  setDirty(uid, true);
  if (supabase) await pushNow(uid);
};
