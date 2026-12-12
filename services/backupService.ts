import { readUserBlob, writeUserBlob, USER_DATA_KEYS, UserDataKey } from './storageService';
import { mergeBlobs, saveRestoredData } from './syncService';
import { supabase } from './supabaseClient';
import { User, Todo } from '../types';

// Full account backup as a JSON file: habits, history, categories, settings, to-dos,
// water/steps/mood. Restoring merges into the account (nothing is lost) or replaces it.

type Blob = Partial<Record<UserDataKey, unknown>>;
export interface BackupFile { app: 'daily-coach'; version: 1; exportedAt: string; account?: { name?: string; email?: string }; data: Blob }

const stamp = () => new Date().toISOString().slice(0, 10);

export const makeBackup = (user: User): BackupFile => ({
  app: 'daily-coach', version: 1, exportedAt: new Date().toISOString(),
  account: { name: user.name, email: user.email },
  data: readUserBlob(user.id),
});

// Saves the file: the share sheet on phones (so it can go to Files, Drive or mail), a download elsewhere.
export const downloadBackup = async (user: User) => {
  const json = JSON.stringify(makeBackup(user), null, 1);
  const name = `daily-coach-backup-${stamp()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (/iPhone|iPad|Android/i.test(navigator.userAgent) && nav.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Daily Coach backup' }); return; }
    catch (e: any) { if (e?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
};

export const parseBackup = (text: string): BackupFile => {
  let raw: any;
  try { raw = JSON.parse(text); } catch { throw new Error('That file is not a Daily Coach backup (not JSON).'); }
  if (raw?.app !== 'daily-coach' || typeof raw.data !== 'object' || !raw.data) throw new Error('That file is not a Daily Coach backup.');
  const data: Blob = {};
  USER_DATA_KEYS.forEach(k => { if (raw.data[k] !== undefined && raw.data[k] !== null) data[k] = raw.data[k]; });
  if (data.habits !== undefined && !Array.isArray(data.habits)) throw new Error('The backup file is damaged (habits).');
  if (data.logs !== undefined && !Array.isArray(data.logs)) throw new Error('The backup file is damaged (history).');
  if (data.todos !== undefined && !Array.isArray(data.todos)) throw new Error('The backup file is damaged (to-dos).');
  return { ...raw, data };
};

export const summarize = (b: BackupFile) => ({
  habits: (b.data.habits as unknown[] | undefined)?.length || 0,
  logs: (b.data.logs as unknown[] | undefined)?.length || 0,
  todos: ((b.data.todos as Todo[] | undefined) || []).filter(t => !t.deleted).length,
});

// merge: keeps everything on the account and adds what's in the file (newest copy wins).
// replace: the account becomes exactly the backup.
export const restoreBackup = async (uid: string, b: BackupFile, mode: 'merge' | 'replace') => {
  const current = readUserBlob(uid);
  let next: Blob;
  if (mode === 'merge') {
    next = mergeBlobs(current, b.data);
  } else {
    // Delete current to-dos (as tombstones so other devices drop them too), then take the file's.
    const now = Date.now();
    const fileTodos = (b.data.todos as Todo[] | undefined) || [];
    const ids = new Set(fileTodos.map(t => t.id));
    const gone = ((current.todos as Todo[] | undefined) || []).filter(t => !ids.has(t.id)).map(t => ({ ...t, deleted: true, updatedAt: now }));
    next = { habits: [], logs: [], migrations: [], ...b.data, todos: [...fileTodos.map(t => ({ ...t, updatedAt: now })), ...gone] };
  }
  writeUserBlob(uid, next);
  await saveRestoredData(uid);
};

// Photos are files in Storage, not in the database row, so they're removed before the account goes.
export const deleteAllMyPhotos = async (uid: string) => {
  if (!supabase) return;
  try {
    const bucket = supabase.storage.from('todo-photos');
    const { data: folders } = await bucket.list(uid, { limit: 1000 });
    const paths: string[] = [];
    for (const f of folders || []) {
      const { data: files } = await bucket.list(`${uid}/${f.name}`, { limit: 1000 });
      (files || []).forEach(x => paths.push(`${uid}/${f.name}/${x.name}`));
    }
    for (let i = 0; i < paths.length; i += 100) await bucket.remove(paths.slice(i, i + 100));
  } catch { /* best effort: photos bucket may not exist */ }
};
