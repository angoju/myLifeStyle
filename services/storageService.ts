
import { DailyLog, Habit, User, Category, CategoryDef, CategoryKind, AppSettings, HabitStatus, Todo } from '../types';
import { DEFAULT_SUB_ITEMS } from '../constants';

const USERS_KEY = 'lc_users';
const CURRENT_USER_KEY = 'lc_current_user_id';

const safeGet = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
};

// Called after any write to the signed-in user's data, so it can be synced to the cloud.
type WriteListener = (key: string) => void;
let writeListener: WriteListener | null = null;
export const setWriteListener = (fn: WriteListener | null) => { writeListener = fn; };

const notifyWrite = (key: string) => {
  const uid = safeGet(CURRENT_USER_KEY);
  if (writeListener && uid && key.startsWith(`lc_${uid}_`)) writeListener(key);
};

const safeSet = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
    notifyWrite(key);
  } catch (e) {}
};

// --- Date Helpers ---
export const toLocalDateString = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getLocalDate = (): string => toLocalDateString(new Date());

// --- User Management ---
export const getCurrentUserId = (): string | null => {
  return safeGet(CURRENT_USER_KEY);
};

// Points the local data cache at a signed-in cloud account (or clears it on sign-out).
export const setCurrentUserId = (userId: string | null) => {
  try {
    if (userId) localStorage.setItem(CURRENT_USER_KEY, userId);
    else localStorage.removeItem(CURRENT_USER_KEY);
  } catch (e) {}
};

// Keys that make up one user's data, synced as a single record.
export const USER_DATA_KEYS = ['habits', 'logs', 'categories', 'settings', 'migrations', 'todos'] as const;
export type UserDataKey = typeof USER_DATA_KEYS[number];

export const readUserBlob = (userId: string): Partial<Record<UserDataKey, unknown>> => {
  const out: Partial<Record<UserDataKey, unknown>> = {};
  USER_DATA_KEYS.forEach(k => {
    const raw = safeGet(`lc_${userId}_${k}`);
    if (raw !== null) { try { out[k] = JSON.parse(raw); } catch {} }
  });
  return out;
};

// Writes without notifying the sync listener (used when the data came from the cloud).
export const writeUserBlob = (userId: string, blob: Partial<Record<UserDataKey, unknown>>) => {
  USER_DATA_KEYS.forEach(k => {
    if (blob[k] === undefined || blob[k] === null) return;
    try { localStorage.setItem(`lc_${userId}_${k}`, JSON.stringify(blob[k])); } catch {}
  });
};

export const clearUserCache = (userId: string) => {
  USER_DATA_KEYS.forEach(k => { try { localStorage.removeItem(`lc_${userId}_${k}`); } catch {} });
  try { localStorage.removeItem(`lc_${userId}_dirty`); } catch {}
};

export const getUsers = (): User[] => {
  const stored = safeGet(USERS_KEY);
  return stored ? JSON.parse(stored) : [];
};

const getUserKey = (baseKey: string): string => {
  const uid = getCurrentUserId();
  if (!uid) throw new Error("No user logged in");
  return `lc_${uid}_${baseKey}`;
};

// --- Habits & Logs ---
export const getHabits = (): Habit[] => {
  try {
    const key = getUserKey('habits');
    const stored = safeGet(key);
    if (!stored) {
      safeSet(key, JSON.stringify([]));
      return [];
    }
    const habits = JSON.parse(stored) as Habit[];
    // Legacy cleanup
    const hasLegacyDefault = habits.some(h => h.id === '1' && h.title.includes('Ginger'));
    if (hasLegacyDefault) {
        safeSet(key, JSON.stringify([]));
        return [];
    }
    return habits;
  } catch (e) {
    return [];
  }
};

export const saveHabits = (habits: Habit[]) => {
  try { safeSet(getUserKey('habits'), JSON.stringify(habits)); } catch (e) {}
};

// Water, steps and mood are stored as one log per day with a "tk:" habit id, so they sync
// (and merge across devices) like habit logs. Habit screens never see them.
export const TRACKER_PREFIX = 'tk:';
export type TrackerKind = 'water' | 'steps' | 'mood';
const isTrackerLog = (l: DailyLog) => typeof l.habitId === 'string' && l.habitId.startsWith(TRACKER_PREFIX);

const getRawLogs = (): DailyLog[] => {
  try {
    const stored = safeGet(getUserKey('logs'));
    return stored ? JSON.parse(stored) : [];
  } catch (e) { return []; }
};
const saveRawLogs = (logs: DailyLog[]) => {
  try { safeSet(getUserKey('logs'), JSON.stringify(logs)); } catch (e) {}
};

export const getLogs = (): DailyLog[] => getRawLogs().filter(l => !isTrackerLog(l));

export const saveLog = (log: DailyLog) => {
  const logs = getRawLogs();
  const updatedLogs = log.id ? [...logs, log] : logs.filter(l => !(l.habitId === log.habitId && l.date === log.date));
  if (!log.id) updatedLogs.push(log);
  saveRawLogs(updatedLogs);
};

export const updateLogValue = (logId: string, newValue: number) => {
  const logs = getRawLogs();
  const index = logs.findIndex(l => l.id === logId);
  if (index !== -1) {
    logs[index].value = newValue;
    saveRawLogs(logs);
  }
};

export const deleteLog = (habitId: string, date: string, logId?: string) => {
  const logs = getRawLogs();
  saveRawLogs(logId ? logs.filter(l => l.id !== logId) : logs.filter(l => !(l.habitId === habitId && l.date === date)));
};

// date -> value for one tracker.
export const getTrackerValues = (kind: TrackerKind): Record<string, number> => {
  const out: Record<string, number> = {};
  getRawLogs().forEach(l => { if (l.habitId === TRACKER_PREFIX + kind) out[l.date] = l.value || 0; });
  return out;
};

export const setTrackerValue = (kind: TrackerKind, date: string, value: number) => {
  saveLog({ date, habitId: TRACKER_PREFIX + kind, status: HabitStatus.COMPLETED, timestamp: Date.now(), value: Math.max(0, Math.round(value)) });
};

export const DEFAULT_TRACKER_GOALS = { water: 8, steps: 8000 };
export const getTrackerGoals = () => ({ ...DEFAULT_TRACKER_GOALS, ...(getSettings().trackerGoals || {}) });

export const getTodayLogs = (): DailyLog[] => {
  const today = getLocalDate();
  return getLogs().filter(l => l.date === today);
};

const DEFAULT_SETTINGS: AppSettings = { darkMode: false, notifications: true };

export const getSettings = (): AppSettings => {
  try {
    const stored = safeGet(getUserKey('settings'));
    return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : { ...DEFAULT_SETTINGS };
  } catch (e) {
    return { ...DEFAULT_SETTINGS };
  }
};

export const saveSettings = (settings: AppSettings) => {
  try { safeSet(getUserKey('settings'), JSON.stringify(settings)); } catch (e) {}
};

// --- To-do list ---
export const DEFAULT_TODO_LISTS = ['Personal', 'Work', 'Shopping', 'Wishlist'];
const TOMBSTONE_MS = 30 * 24 * 3600 * 1000;

// Every stored to-do, including deleted ones (needed for sync).
export const getAllTodos = (): Todo[] => {
  try {
    const stored = safeGet(getUserKey('todos'));
    return stored ? JSON.parse(stored) : [];
  } catch (e) { return []; }
};

export const getTodos = (): Todo[] => getAllTodos().filter(t => !t.deleted);

export const saveTodos = (todos: Todo[]) => {
  const cutoff = Date.now() - TOMBSTONE_MS;
  try { safeSet(getUserKey('todos'), JSON.stringify(todos.filter(t => !t.deleted || t.updatedAt > cutoff))); } catch (e) {}
};

// Replaces (or adds) one to-do, stamping it as the newest copy.
export const upsertTodo = (todo: Todo) => {
  const all = getAllTodos();
  const next = { ...todo, updatedAt: Date.now() };
  const i = all.findIndex(t => t.id === todo.id);
  if (i === -1) all.push(next); else all[i] = next;
  saveTodos(all);
};

export const deleteTodo = (id: string) => {
  saveTodos(getAllTodos().map(t => (t.id === id ? { ...t, deleted: true, updatedAt: Date.now() } : t)));
};

export const getTodoLists = (): string[] => {
  const s = getSettings().todoLists;
  return s && s.length ? s : [...DEFAULT_TODO_LISTS];
};

export const saveTodoLists = (lists: string[]) => saveSettings({ ...getSettings(), todoLists: lists });

// --- DYNAMIC CATEGORY MANAGEMENT SYSTEM ---

const generateId = () => Math.random().toString(36).substr(2, 9);

// Built-in categories that log a value instead of a plain Done tap.
const DEFAULT_KINDS: Partial<Record<string, CategoryKind>> = {
  [Category.EDUCATION]: 'duration',
  [Category.SLEEP]: 'sleep',
};

export const initCategories = () => {
  try {
    const key = getUserKey('categories');
    const stored = safeGet(key);
    
    // Only initialize if empty
    if (!stored) {
      const initialData: CategoryDef[] = Object.values(Category).map(catName => {
        const defaultItems = DEFAULT_SUB_ITEMS[catName] || [];
        return {
          id: generateId(),
          name: catName,
          items: defaultItems.map(item => ({ id: generateId(), name: item })),
          isDefault: true,
          kind: DEFAULT_KINDS[catName] || 'simple'
        };
      });
      safeSet(key, JSON.stringify(initialData));
    }
  } catch (e) {}
};

export const getCategories = (): CategoryDef[] => {
  try {
    const key = getUserKey('categories');
    const stored = safeGet(key);
    if (!stored) {
        initCategories();
        const recheck = safeGet(key);
        return recheck ? JSON.parse(recheck) : [];
    }
    const cats = JSON.parse(stored) as CategoryDef[];
    // Migration: add categories introduced after this user's list was created (once only,
    // so a user who deletes one doesn't get it back).
    const migKey = getUserKey('migrations');
    const done: string[] = JSON.parse(safeGet(migKey) || '[]');
    if (!done.includes('medicine-v1')) {
        if (!cats.some(c => c.name.toLowerCase() === Category.MEDICINE.toLowerCase())) {
            const sup = cats.findIndex(c => c.name === Category.SUPPLEMENTS);
            const at = sup === -1 ? cats.length : sup + 1;
            cats.splice(at, 0, {
                id: generateId(),
                name: Category.MEDICINE,
                items: (DEFAULT_SUB_ITEMS[Category.MEDICINE] || []).map(name => ({ id: generateId(), name })),
                isDefault: true,
                kind: 'simple',
            });
            safeSet(key, JSON.stringify(cats));
        }
        safeSet(migKey, JSON.stringify([...done, 'medicine-v1']));
    }
    // Migration: categories saved before `kind` existed get it from their original built-in name.
    let migrated = false;
    cats.forEach(c => {
        if (!c.kind) {
            c.kind = DEFAULT_KINDS[c.name] || 'simple';
            migrated = true;
        }
    });
    if (migrated) safeSet(key, JSON.stringify(cats));
    return cats;
  } catch (e) { return []; }
};

// How a habit in this category is logged. Looked up by the category's current name,
// so renaming "Sleep" to "Rest" keeps sleep logging.
export const getCategoryKind = (categoryName: string, cats: CategoryDef[] = getCategories()): CategoryKind => {
    const cat = cats.find(c => c.name === categoryName);
    if (cat?.kind) return cat.kind;
    return DEFAULT_KINDS[categoryName] || 'simple';
};

const saveCategories = (cats: CategoryDef[]) => {
    safeSet(getUserKey('categories'), JSON.stringify(cats));
};

// --- Category CRUD ---

export const addCategory = (name: string) => {
    const cats = getCategories();
    if (cats.some(c => c.name.toLowerCase() === name.toLowerCase())) {
        throw new Error("Category already exists");
    }
    cats.push({
        id: generateId(),
        name,
        items: [],
        kind: 'simple'
    });
    saveCategories(cats);
};

export const updateCategory = (id: string, newName: string) => {
    const cats = getCategories();
    const cat = cats.find(c => c.id === id);
    if (!cat) return;
    if (cats.some(c => c.id !== id && c.name.toLowerCase() === newName.toLowerCase())) {
        throw new Error("Category already exists");
    }

    const oldName = cat.name;
    cat.name = newName;
    saveCategories(cats);

    // CASCADE: Update all habits using this category
    const habits = getHabits();
    let habitChanged = false;
    habits.forEach(h => {
        if (h.category === oldName) {
            h.category = newName;
            habitChanged = true;
        }
    });
    if (habitChanged) saveHabits(habits);
};

export const deleteCategory = (id: string, deleteSubItems: boolean) => {
    const cats = getCategories();
    const catIndex = cats.findIndex(c => c.id === id);
    if (catIndex === -1) return;

    const catName = cats[catIndex].name;
    cats.splice(catIndex, 1);
    saveCategories(cats);

    // CASCADE: Update habits
    const habits = getHabits();
    let habitChanged = false;
    habits.forEach(h => {
        if (h.category === catName) {
            h.category = "Unassigned"; // Or "General"
            habitChanged = true;
        }
    });
    if (habitChanged) saveHabits(habits);
};

// --- Sub-Item CRUD ---

export const addSubItem = (categoryId: string, itemName: string) => {
    const cats = getCategories();
    const cat = cats.find(c => c.id === categoryId);
    if (!cat) return;

    if (cat.items.some(i => i.name.toLowerCase() === itemName.toLowerCase())) {
        // Prevent dupes silently or throw
        return; 
    }

    cat.items.push({ id: generateId(), name: itemName });
    saveCategories(cats);
};

export const updateSubItem = (categoryId: string, itemId: string, newName: string) => {
    const cats = getCategories();
    const cat = cats.find(c => c.id === categoryId);
    if (!cat) return;

    const item = cat.items.find(i => i.id === itemId);
    if (!item) return;

    const oldName = item.name;
    item.name = newName;
    saveCategories(cats);

    // CASCADE: Update habits
    const habits = getHabits();
    let habitChanged = false;
    habits.forEach(h => {
        if (h.category === cat.name && h.title === oldName) {
            h.title = newName;
            habitChanged = true;
        }
    });
    if (habitChanged) saveHabits(habits);
};

export const deleteSubItem = (categoryId: string, itemId: string) => {
    const cats = getCategories();
    const cat = cats.find(c => c.id === categoryId);
    if (!cat) return;

    const itemIndex = cat.items.findIndex(i => i.id === itemId);
    if (itemIndex === -1) return;

    const itemName = cat.items[itemIndex].name;
    cat.items.splice(itemIndex, 1);
    saveCategories(cats);

    // CASCADE: Remove habits or mark them? Prompt said "Remove it from existing habits or mark as Undefined"
    // We will mark title as "Undefined Task" or leave it. 
    // Actually, usually users prefer keeping the habit even if removed from template list.
    // But prompt says: "clear from dependent habits".
    const habits = getHabits();
    const newHabits = habits.filter(h => !(h.category === cat.name && h.title === itemName));
    if (newHabits.length !== habits.length) {
        saveHabits(newHabits);
    }
};

// Helper for Habit Editor to find ID by Name
export const getCategoryIdByName = (name: string): string | undefined => {
    const cats = getCategories();
    return cats.find(c => c.name === name)?.id;
};


// --- Streaks ---

const MAX_STREAK_LOOKBACK_DAYS = 366;

const daysAgo = (n: number): Date => {
    const d = new Date();
    d.setHours(12, 0, 0, 0); // midday avoids DST edge cases
    d.setDate(d.getDate() - n);
    return d;
};

// Consecutive scheduled days this habit was completed, counting back from today.
// Skipped days and days it isn't scheduled don't break the streak; today doesn't
// break it while it's still pending.
export const getHabitStreak = (habit: Habit, logs: DailyLog[]): number => {
    const byDate = new Map<string, DailyLog[]>();
    logs.forEach(l => {
        if (l.habitId !== habit.id) return;
        const list = byDate.get(l.date) || [];
        list.push(l);
        byDate.set(l.date, list);
    });

    let streak = 0;
    for (let i = 0; i < MAX_STREAK_LOOKBACK_DAYS; i++) {
        const d = daysAgo(i);
        if (habit.frequency && habit.frequency.length > 0 && !habit.frequency.includes(d.getDay())) continue;
        const dayLogs = byDate.get(toLocalDateString(d)) || [];
        if (dayLogs.some(l => l.status === HabitStatus.COMPLETED)) streak++;
        else if (dayLogs.some(l => l.status === HabitStatus.SKIPPED)) continue;
        else if (i === 0) continue;
        else break;
    }
    return streak;
};

// Consecutive days with at least one completed habit. Today counts once something is done;
// until then the streak carries on from yesterday.
export const getOverallStreak = (logs: DailyLog[]): number => {
    const doneDates = new Set(logs.filter(l => l.status === HabitStatus.COMPLETED).map(l => l.date));
    let streak = 0;
    for (let i = 0; i < MAX_STREAK_LOOKBACK_DAYS; i++) {
        if (doneDates.has(toLocalDateString(daysAgo(i)))) streak++;
        else if (i === 0) continue;
        else break;
    }
    return streak;
};

export const getBestStreak = (logs: DailyLog[]): number => {
    const dates = [...new Set(logs.filter(l => l.status === HabitStatus.COMPLETED).map(l => l.date))].sort();
    let best = 0, run = 0, prev: Date | null = null;
    for (const ds of dates) {
        const [y, m, d] = ds.split('-').map(Number);
        const cur = new Date(y, m - 1, d, 12);
        run = prev && Math.round((cur.getTime() - prev.getTime()) / 86400000) === 1 ? run + 1 : 1;
        best = Math.max(best, run);
        prev = cur;
    }
    return best;
};

// Medicines are tracked by doses taken, not streaks.
export const isMedicineHabit = (habit: Pick<Habit, 'category'>): boolean => /medic/i.test(habit.category || '');

// Share of medicine doses taken over the last `days` days (today counts only doses whose
// time has passed or that are already taken). Counting starts at the first day a medicine
// was logged, so newly added medicines don't show as missed for the days before.
export const getMedicineAdherence = (habits: Habit[], logs: DailyLog[], days = 7, now = new Date()) => {
    const meds = habits.filter(h => h.enabled !== false && isMedicineHabit(h));
    if (meds.length === 0) return null;
    const ids = new Set(meds.map(h => h.id));
    const medLogs = logs.filter(l => ids.has(l.habitId));
    const firstDate = medLogs.map(l => l.date).sort()[0];
    if (!firstDate) return null;
    const done = new Set(medLogs.filter(l => l.status === HabitStatus.COMPLETED).map(l => `${l.habitId}|${l.date}`));
    const skipped = new Set(medLogs.filter(l => l.status === HabitStatus.SKIPPED).map(l => `${l.habitId}|${l.date}`));
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    let due = 0, taken = 0;
    for (let i = 0; i < days; i++) {
        const d = daysAgo(i);
        const ds = toLocalDateString(d);
        if (ds < firstDate) break;
        for (const h of meds) {
            if (h.frequency && h.frequency.length > 0 && !h.frequency.includes(d.getDay())) continue;
            const key = `${h.id}|${ds}`;
            if (skipped.has(key)) continue;
            const isDone = done.has(key);
            if (i === 0 && !isDone && h.time > nowHHMM) continue; // later today
            due++;
            if (isDone) taken++;
        }
    }
    return due ? { taken, due, pct: Math.round((taken / due) * 100) } : null;
};

// Like getOverallStreak, but only counting the given habits.
export const getStreakFor = (habitIds: Set<string>, logs: DailyLog[]): number =>
    getOverallStreak(logs.filter(l => habitIds.has(l.habitId)));
