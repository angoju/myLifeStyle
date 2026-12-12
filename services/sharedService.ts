import { supabase } from './supabaseClient';
import { getCurrentUserId } from './storageService';
import { Todo } from '../types';

// Shared to-do lists (supabase/shared.sql). Each task is one row in shared_todos, so two people
// editing different tasks never overwrite each other. A copy is kept on the device for offline use.

export interface SharedMember { user_id: string; display_name: string | null }
export interface SharedList { id: string; name: string; owner_id: string; invite_code: string; members: SharedMember[]; label: string }

const cacheKey = () => `lc_${getCurrentUserId()}_shared`;
type Cache = { lists: SharedList[]; todos: Todo[] };

export const readSharedCache = (): Cache => {
  try { return JSON.parse(localStorage.getItem(cacheKey()) || 'null') || { lists: [], todos: [] }; } catch { return { lists: [], todos: [] }; }
};
const writeCache = (c: Cache) => { try { localStorage.setItem(cacheKey(), JSON.stringify(c)); } catch { /* full */ } };

export const friendlySharedError = (msg = '') =>
  /relation .* does not exist|could not find the function|schema cache|PGRST202|42P01/i.test(msg) ? 'Shared lists are not set up yet: run supabase/shared.sql in Supabase.'
  : /fetch|network|Failed to/i.test(msg) ? 'Shared lists need internet. Try again when you are online.'
  : msg || 'Something went wrong with the shared list.';

const must = () => { if (!supabase) throw new Error('Shared lists need the cloud account.'); return supabase; };

// Shared list names shown next to your own lists; a clash gets " (shared)" added.
const labelLists = (lists: Omit<SharedList, 'label'>[], ownNames: string[]): SharedList[] => {
  const used = new Set(ownNames.map(n => n.toLowerCase()));
  return lists.map(l => {
    let label = l.name;
    if (used.has(label.toLowerCase())) label = `${l.name} (shared)`;
    let n = 2; while (used.has(label.toLowerCase())) label = `${l.name} (shared ${n++})`;
    used.add(label.toLowerCase());
    return { ...l, label };
  });
};

const toTodo = (row: { id: string; list_id: string; data: any }, lists: SharedList[]): Todo => {
  const l = lists.find(x => x.id === row.list_id);
  return { ...row.data, id: row.id, shared: row.list_id, list: l?.label || row.data?.list || 'Shared' };
};

// Pulls every shared list you belong to and their tasks. Returns null when shared lists aren't set up.
export const fetchShared = async (ownNames: string[]): Promise<Cache | null> => {
  if (!supabase || !getCurrentUserId()) return null;
  const { data: lists, error } = await supabase.from('shared_lists').select('id, name, owner_id, invite_code').order('created_at');
  if (error) { if (/does not exist|schema cache|42P01/i.test(error.message)) return null; throw new Error(friendlySharedError(error.message)); }
  const ids = (lists || []).map(l => l.id);
  let members: any[] = [], rows: any[] = [];
  if (ids.length) {
    const [m, t] = await Promise.all([
      supabase.from('shared_list_members').select('list_id, user_id, display_name').in('list_id', ids),
      supabase.from('shared_todos').select('list_id, id, data').in('list_id', ids),
    ]);
    if (m.error) throw new Error(friendlySharedError(m.error.message));
    if (t.error) throw new Error(friendlySharedError(t.error.message));
    members = m.data || []; rows = t.data || [];
  }
  const labelled = labelLists((lists || []).map(l => ({ ...l, members: members.filter(m => m.list_id === l.id).map(({ user_id, display_name }) => ({ user_id, display_name })) })), ownNames);
  const cache = { lists: labelled, todos: rows.map(r => toTodo(r, labelled)) };
  writeCache(cache);
  return cache;
};

const strip = (t: Todo) => { const { shared, ...rest } = t; return rest; };

export const upsertSharedTodo = async (t: Todo) => {
  const c = readSharedCache();
  const i = c.todos.findIndex(x => x.id === t.id);
  if (i >= 0) c.todos[i] = t; else c.todos.push(t);
  writeCache(c);
  const { error } = await must().from('shared_todos').upsert({ list_id: t.shared, id: t.id, data: strip(t), updated_at: new Date().toISOString(), updated_by: getCurrentUserId() });
  if (error) throw new Error(friendlySharedError(error.message));
};

export const deleteSharedTodo = async (t: Todo) => {
  const c = readSharedCache();
  writeCache({ ...c, todos: c.todos.filter(x => x.id !== t.id) });
  const { error } = await must().from('shared_todos').delete().eq('list_id', t.shared!).eq('id', t.id);
  if (error) throw new Error(friendlySharedError(error.message));
};

export const createSharedList = async (name: string, displayName: string): Promise<{ id: string; invite_code: string }> => {
  const { data, error } = await must().rpc('create_shared_list', { p_name: name, p_display_name: displayName });
  if (error) throw new Error(friendlySharedError(error.message));
  return data as { id: string; invite_code: string };
};

export const joinSharedList = async (code: string, displayName: string): Promise<string> => {
  const { data, error } = await must().rpc('join_shared_list', { p_code: code, p_display_name: displayName });
  if (error) throw new Error(/No list found/i.test(error.message) ? 'No shared list has that code. Check it and try again.' : friendlySharedError(error.message));
  return data as string;
};

export const renameSharedList = async (id: string, name: string) => {
  const { error } = await must().from('shared_lists').update({ name }).eq('id', id);
  if (error) throw new Error(friendlySharedError(error.message));
};

export const leaveSharedList = async (id: string) => {
  const { error } = await must().from('shared_list_members').delete().eq('list_id', id).eq('user_id', getCurrentUserId()!);
  if (error) throw new Error(friendlySharedError(error.message));
};

export const deleteSharedList = async (id: string) => {
  const { error } = await must().from('shared_lists').delete().eq('id', id);
  if (error) throw new Error(friendlySharedError(error.message));
};

export const resetInvite = async (id: string): Promise<string> => {
  const { data, error } = await must().rpc('reset_shared_invite', { p_list: id });
  if (error) throw new Error(friendlySharedError(error.message));
  return data as string;
};

export const inviteLink = (code: string) => `${window.location.origin}/?join=${code}`;

// Calls back (debounced) whenever another member changes a task in one of your lists.
export const watchShared = (onChange: () => void): (() => void) => {
  if (!supabase) return () => {};
  let t: number | undefined;
  const ch = supabase.channel(`shared-todos-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_todos' }, () => { window.clearTimeout(t); t = window.setTimeout(onChange, 400); })
    .subscribe();
  return () => { window.clearTimeout(t); supabase!.removeChannel(ch); };
};
