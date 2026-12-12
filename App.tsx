
import React, { useState, useEffect, useLayoutEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { CloudOff, BarChart3, Home, Settings, CalendarDays, Bell, Plus, X, Sparkles, Flame, Loader2, CheckCheck, Pill, ArrowLeft, Pencil, Trash2, ListChecks } from 'lucide-react';
import { Habit, DailyLog, HabitStatus, User, CategoryDef, ThemeMode, Todo } from './types';
import { getHabits, saveHabits, getTodayLogs, getLogs, saveLog, deleteLog, updateLogValue, getSettings, saveSettings, setCurrentUserId, clearUserCache, getLocalDate, initCategories, getCategories, getCategoryKind, getHabitStreak, getOverallStreak, isMedicineHabit, getMedicineAdherence, getStreakFor, updateCategory, getCategoryIdByName, getTodos, getAllTodos, saveTodos, upsertTodo, deleteTodo, getTodoLists, saveTodoLists } from './services/storageService';
import { completeTodo, parseQuickAdd, scheduleTodoReminders, clearTodoReminders, todayStr, friendlyTime, scheduleDigest, clearDigest } from './services/todoService';
import { refreshPushOwner, forgetPushOnSignOut, pushActiveHere } from './services/pushService';
import { scheduleReminders, clearReminders, showSystemNotification, requestNotificationPermission, registerServiceWorker, msUntilMidnight } from './services/reminderService';
import { dayPartOf, greetingFor, quoteOfTheDay, DayPart, isNightNow } from './services/quotes';
import { supabase } from './services/supabaseClient';
import { toAppUser, signOut, deleteMyAccount } from './services/authService';
import { startSync, stopSync, refreshFromCloud, scrubLegacyPasswords, onSyncStatus, SyncStatus, onLateSync } from './services/syncService';
import { formatFrequency } from './constants';
import HabitRow from './components/HabitRow';
import HeaderScene from './components/HeaderScene';
import HeaderLive from './components/HeaderLive';
import type { Sky } from './services/weatherService';
import Celebration, { CelebrationKind } from './components/Celebration';
import CategoryTiles, { CategorySummary } from './components/CategoryTiles';
import AuthScreen from './components/AuthScreen';
import HabitEditor from './components/HabitEditor';
import TodoEditor from './components/TodoEditor';
import FocusTimer from './components/FocusTimer';
import TodayTimeline from './components/TodayTimeline';
import { deleteTodoPhotos } from './services/photoService';
import { SharedList, fetchShared, readSharedCache, upsertSharedTodo, deleteSharedTodo, createSharedList, joinSharedList, renameSharedList, leaveSharedList, deleteSharedList, watchShared } from './services/sharedService';
import ShareListSheet from './components/ShareListSheet';
import { HomeTodoCard } from './components/TodoRow';
import TrackersCard from './components/TrackersCard';
import { deleteAllMyPhotos } from './services/backupService';
import { getTrackerValues, getTrackerGoals } from './services/storageService';
import { AchievementInput, computeAchievements, weekStartOf } from './services/insightsService';
const WeeklyReview = lazy(() => import('./components/WeeklyReview'));

const generateId = () => Math.random().toString(36).substr(2, 9);

// Charts and history load on first open, so the first page load stays small.
const Dashboard = lazy(() => import('./components/Dashboard'));
const HistoryScreen = lazy(() => import('./components/HistoryScreen'));
const TodoScreen = lazy(() => import('./components/TodoScreen'));
const SettingsScreen = lazy(() => import('./components/SettingsScreen'));
const TabLoading = () => <div className="flex justify-center py-20"><Loader2 className="animate-spin text-primary" size={24} /></div>;

// Habits that share a time go into one tile, in time order.
const groupByTime = (list: Habit[]) => {
  const groups: { time: string; items: Habit[] }[] = [];
  list.forEach(h => {
    const last = groups[groups.length - 1];
    if (last && last.time === h.time) last.items.push(h);
    else groups.push({ time: h.time, items: [h] });
  });
  return groups;
};

const partOfDay = (time: string) => {
  const h = parseInt(time.slice(0, 2), 10);
  if (isNaN(h)) return 'Anytime';
  if (h < 5) return 'Late night';
  if (h < 12) return 'Morning';
  if (h < 17) return 'Afternoon';
  if (h < 21) return 'Evening';
  return 'Night';
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'history' | 'dashboard' | 'settings' | 'todo'>(() => (window.location.pathname === '/admin' ? 'settings' : 'home'));
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [themeMode, setThemeMode] = useState<ThemeMode>('auto');
  const [clockTick, setClockTick] = useState(0);
  const darkMode = themeMode === 'auto' ? isNightNow() : themeMode === 'dark';
  void clockTick;
  const [quoteHiddenFor, setQuoteHiddenFor] = useState(() => localStorage.getItem('lc_quote_hidden') || '');
  const [categories, setCategories] = useState<CategoryDef[]>([]);
  const [allLogs, setAllLogs] = useState<DailyLog[]>([]);
  const [notificationsOn, setNotificationsOn] = useState(true);
  const [today, setToday] = useState(getLocalDate());
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [selectingCats, setSelectingCats] = useState(false);
  const [selectedCats, setSelectedCats] = useState<Set<string>>(new Set());
  // Re-render every minute so "missed" / "up next" stay current.
  const [, setMinuteTick] = useState(0);
  useEffect(() => {
    const bump = () => setMinuteTick(n => n + 1);
    const t = window.setInterval(bump, 60000);
    const onShow = () => { if (document.visibilityState === 'visible') bump(); };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', bump);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('focus', bump); };
  }, []);
  const [reminderBanner, setReminderBanner] = useState<Habit | null>(null);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [todoLists, setTodoLists] = useState<string[]>([]);
  const [todoEditing, setTodoEditing] = useState<Partial<Todo> | null>(null);
  const [todoAddSignal, setTodoAddSignal] = useState(0);
  const [todoToast, setTodoToast] = useState<{ text: string; undo?: Todo } | null>(null);
  const [focusTodo, setFocusTodo] = useState<Todo | null>(null);
  const [digestVersion, setDigestVersion] = useState(0);
  // Shared lists (family lists): their tasks live in Supabase, merged with your own here.
  const [sharedLists, setSharedLists] = useState<SharedList[]>([]);
  const [sharedTodos, setSharedTodos] = useState<Todo[]>([]);
  const [shareSheet, setShareSheet] = useState<string | null>(null);
  const allTodos = React.useMemo(() => [...todos, ...sharedTodos], [todos, sharedTodos]);
  const allListNames = React.useMemo(() => [...todoLists, ...sharedLists.map(l => l.label)], [todoLists, sharedLists]);
  const todoListsRef = useRef<string[]>([]);
  todoListsRef.current = todoLists;
  const refreshShared = useCallback(async () => {
    try {
      const c = await fetchShared(todoListsRef.current);
      if (c) { setSharedLists(c.lists); setSharedTodos(c.todos); }
    } catch (e) { console.warn('Shared lists:', e); }
  }, []);
  const convertingTodo = useRef<string | null>(null);
  const [homeView, setHomeView] = useState<'routine' | 'timeline'>(() => (localStorage.getItem('lc_home_view') === 'timeline' ? 'timeline' : 'routine'));
  
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Partial<Habit>>({});
  const [authReady, setAuthReady] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  const resetState = () => {
    setCurrentUser(null);
    setHabits([]);
    setLogs([]);
    setAllLogs([]);
    setCategories([]);
    setReminderBanner(null);
    clearReminders();
    clearTodoReminders();
    setTodos([]);
    setTodoEditing(null);
    setSharedLists([]); setSharedTodos([]);
    setActiveTab('home');
  };

  // Follow the Supabase session: sign-in loads (and syncs) that account's data.
  useEffect(() => {
    registerServiceWorker();
    scrubLegacyPasswords();
    onSyncStatus(setSyncStatus);
    onLateSync(() => { if (activeId) loadUserData(); });
    if (!supabase) { setAuthReady(true); return; }

    let activeId: string | null = null;
    const handleSession = async (sessionUser: Parameters<typeof toAppUser>[0] | null) => {
      if (sessionUser) {
        if (activeId === sessionUser.id) return;
        activeId = sessionUser.id;
        const user = toAppUser(sessionUser);
        setCurrentUserId(user.id);
        await startSync(user);
        refreshPushOwner();
        setCurrentUser(user);
        loadUserData();
      } else if (activeId) {
        activeId = null;
        await stopSync({ flush: false });
        setCurrentUserId(null);
        resetState();
      }
      setAuthReady(true);
    };

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      // Supabase advises not awaiting other Supabase calls inside this callback.
      window.setTimeout(() => { handleSession(session?.user ?? null); }, 0);
    });
    return () => { data.subscription.unsubscribe(); onSyncStatus(null); };
  }, []);

  // Pick up changes made on another device when the app comes back to the foreground.
  useEffect(() => {
    if (!currentUser) return;
    const onVisible = async () => {
      if (document.visibilityState !== 'visible') return;
      if (await refreshFromCloud()) loadUserData();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible); };
  }, [currentUser]);

  // Re-reads logs from storage; also keeps the full log list used for streaks in sync.
  const refreshLogs = useCallback(() => {
    setLogs(getTodayLogs());
    setAllLogs(getLogs());
  }, []);

  // Re-reads habits and categories from storage. Called after the category manager closes,
  // because renames and deletions there change habits directly in storage.
  const refreshHabits = useCallback(() => {
    setHabits(getHabits());
    setCategories(getCategories());
  }, []);

  const loadUserData = async () => {
    // Initialize DBs
    initCategories();

    const settings = getSettings();
    setThemeMode(settings.themeMode ?? 'auto');
    setCurrentUser(u => (u ? { ...u, avatar: settings.avatar } : u));
    setNotificationsOn(settings.notifications);
    setHabits(getHabits());
    setCategories(getCategories());
    setLogs(getTodayLogs());
    setAllLogs(getLogs());
    setTodos(getTodos());
    setTodoLists(getTodoLists());
    const cached = readSharedCache();
    setSharedLists(cached.lists); setSharedTodos(cached.todos);
    window.setTimeout(refreshShared, 0);
  };

  // Roll over to the new day at midnight if the app is left open.
  useEffect(() => {
    if (!currentUser) return;
    const t = window.setTimeout(() => {
      setToday(getLocalDate());
      refreshLogs();
    }, msUntilMidnight());
    return () => window.clearTimeout(t);
  }, [currentUser, today, refreshLogs]);

  // Schedule today's reminders whenever habits, today's logs or the setting change.
  useEffect(() => {
    if (!currentUser || !notificationsOn) {
      clearReminders();
      return;
    }
    scheduleReminders(habits, logs, async (habit) => {
      // With phone notifications on, the server sends the system notification; just show the banner.
      if (pushActiveHere()) {
        if (document.visibilityState === 'visible') setReminderBanner(habit);
        return;
      }
      const shown = await showSystemNotification(
        `Time for ${habit.title}`,
        habit.description ? `${habit.time} · ${habit.description}` : `Scheduled at ${habit.time}`,
        `habit-${habit.id}`
      );
      if (!shown || document.visibilityState === 'visible') setReminderBanner(habit);
    });
    return () => clearReminders();
  }, [currentUser, habits, logs, notificationsOn, today]);

  // Reminders for to-dos due today (phone push covers them when the app is closed).
  useEffect(() => {
    if (!currentUser || !notificationsOn) { clearTodoReminders(); return; }
    scheduleTodoReminders(allTodos, async (t) => {
      const asHabit = { id: `todo:${t.id}`, title: t.title, description: t.notes, time: t.time || '', category: t.list, frequency: [], enabled: true } as Habit;
      if (pushActiveHere()) { if (document.visibilityState === 'visible') setReminderBanner(asHabit); return; }
      const shown = await showSystemNotification(`To-do: ${t.title}`, `${t.time ? friendlyTime(t.time) : 'Now'} · ${t.list}${t.notes ? ` · ${t.notes}` : ''}`, `todo-${t.id}`);
      if (!shown || document.visibilityState === 'visible') setReminderBanner(asHabit);
    });
    return () => clearTodoReminders();
  }, [currentUser, allTodos, notificationsOn, today]);

  // Morning plan and evening nudge while the app is open; with phone notifications on, the server sends them.
  useEffect(() => {
    if (!currentUser || !notificationsOn) { clearDigest(); return; }
    scheduleDigest(getSettings().digest, habits, allTodos, async (title, body, kind) => {
      if (pushActiveHere()) return;
      const shown = await showSystemNotification(title, body, `digest-${kind}`);
      if (!shown || document.visibilityState === 'visible') setReminderBanner({ id: `todo:digest-${kind}`, title, description: body, time: '', category: '', frequency: [], enabled: true } as Habit);
    });
    return () => clearDigest();
  }, [currentUser, habits, allTodos, notificationsOn, today, digestVersion]);

  // Live changes from other members, and a refresh when the app comes back to the front.
  useEffect(() => {
    if (!currentUser) return;
    const stop = watchShared(refreshShared);
    const onVis = () => { if (document.visibilityState === 'visible') refreshShared(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, [currentUser, refreshShared]);

  // Opening an invite link (/?join=CODE) offers to join that list.
  useEffect(() => {
    if (!currentUser) return;
    const code = new URLSearchParams(window.location.search).get('join');
    if (!code) return;
    window.history.replaceState(null, '', window.location.pathname);
    window.setTimeout(() => joinByCode(code), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  // Quietly fetch the other tabs after start-up, so they open instantly (and work offline).
  useEffect(() => {
    const t = window.setTimeout(() => { [import('./components/Dashboard'), import('./components/HistoryScreen'), import('./components/TodoScreen'), import('./components/SettingsScreen')].forEach(p => p.catch(() => {})); }, 4000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', darkMode ? '#0b1120' : '#4f46e5');
  }, [darkMode]);

  // In auto mode, re-check once a minute (and on return to the app) so the theme flips at dusk and dawn.
  useEffect(() => {
    if (themeMode !== 'auto') return;
    const bump = () => setClockTick(t => t + 1);
    const id = window.setInterval(bump, 60 * 1000);
    document.addEventListener('visibilitychange', bump);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', bump); };
  }, [themeMode]);

  const handleLogout = async () => {
    const uid = currentUser?.id;
    await forgetPushOnSignOut();
    await stopSync({ flush: true });
    if (uid) clearUserCache(uid); // don't leave this account's data on a shared device
    setCurrentUserId(null);
    resetState();
    await signOut();
  };

  // The Delete account sheet has already asked for confirmation.
  const handleDeleteAccount = async () => {
    if (!currentUser) return;
    try {
      const uid = currentUser.id;
      await deleteAllMyPhotos(uid);
      await stopSync({ flush: false });
      await deleteMyAccount();
      await forgetPushOnSignOut(); // the server copy went with the account; this stops it on the phone
      clearUserCache(uid);
      try { Object.keys(localStorage).filter(k => k.startsWith(`lc_${uid}_`)).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ }
      setCurrentUserId(null);
      resetState();
    } catch (e: any) {
      alert(e?.message || 'Could not delete the account. Please try again.');
    }
  };

  const handleHabitAction = (habitId: string, status: HabitStatus, value?: number) => {
    const date = getLocalDate();
    if (status === HabitStatus.PENDING) {
      deleteLog(habitId, date);
    } else {
      const newLog: DailyLog = {
        date, habitId, status, timestamp: Date.now(), value
      };
      if (value !== undefined) newLog.id = generateId();
      saveLog(newLog);
    }
    refreshLogs();
  };

  const handleUpdateLog = (logId: string, newValue: number) => {
      updateLogValue(logId, newValue);
      refreshLogs();
  };

  const handleDeleteLog = (habitId: string, logId: string) => {
      const date = getLocalDate();
      deleteLog(habitId, date, logId);
      refreshLogs();
  };

  const [editorKey, setEditorKey] = useState(0);
  const saveHabit = (habitData: Partial<Habit>, addAnother = false) => {
    if (!habitData.title || !habitData.time) return;
    // Start from storage, not state: the category manager may have changed habits since the last render.
    const newHabits = getHabits();
    const finalFreq = habitData.frequency || [];

    if (habitData.id) {
      const index = newHabits.findIndex(h => h.id === habitData.id);
      if (index !== -1) newHabits[index] = { ...newHabits[index], ...habitData, frequency: finalFreq } as Habit;
    } else {
      newHabits.push({
        id: generateId(),
        title: habitData.title!,
        time: habitData.time!,
        category: habitData.category || 'Morning Routine',
        description: habitData.description || '',
        frequency: finalFreq,
        enabled: true
      });
    }
    setHabits(newHabits);
    saveHabits(newHabits);
    setCategories(getCategories());
    if (addAnother) {
      // Keep the sheet open with the same category and days, ready for the next item.
      setEditingHabit({ category: habitData.category, frequency: finalFreq, lastAdded: habitData.title } as Partial<Habit>);
      setEditorKey(k => k + 1);
      return;
    }
    setIsEditorOpen(false);
    setEditingHabit({});
    // A to-do turned into a habit leaves the to-do list.
    if (convertingTodo.current) { const c = allTodos.find(x => x.id === convertingTodo.current); if (c) dropTodo(c); convertingTodo.current = null; }

    // Feedback to user about when the habit will appear
    const todayIndex = new Date().getDay();
    if (finalFreq.length > 0 && !finalFreq.includes(todayIndex)) {
        alert(`Habit Saved!\n\nThis habit is scheduled for ${formatFrequency(finalFreq)}.\nIt will appear in your routine on those days.`);
    }
  };

  const deleteHabit = (id: string) => {
    const target = habits.find(h => h.id === id);
    if (!confirm(`Delete "${target?.title || 'this habit'}"? Its history stays, but the habit is removed.`)) return;
    const newHabits = getHabits().filter(h => h.id !== id);
    setHabits(newHabits);
    saveHabits(newHabits);
    setIsEditorOpen(false);
  };

  const toggleNotifications = async () => {
    const next = !notificationsOn;
    if (next) await requestNotificationPermission();
    setNotificationsOn(next);
    saveSettings({ ...getSettings(), notifications: next });
  };

  const sendTestReminder = async () => {
    await requestNotificationPermission();
    const sample = habits[0] || ({ id: 'test', title: 'your next habit', time: '', frequency: [], enabled: true, category: '' } as Habit);
    const shown = await showSystemNotification('Reminders are working', `You'll get a reminder like this for ${sample.title}.`, 'test-reminder');
    if (!shown) setReminderBanner(sample);
  };

  const changeTheme = (mode: ThemeMode) => {
    setThemeMode(mode);
    const prev = getSettings();
    saveSettings({ ...prev, themeMode: mode, darkMode: mode === 'auto' ? prev.darkMode : mode === 'dark' });
  };

  // Name or photo changed in the profile sheet.
  const updateProfile = (patch: Partial<User>) => setCurrentUser(u => (u ? { ...u, ...patch } : u));

  // ---- To-do list ----
  const refreshTodos = () => { setTodos(getTodos()); setTodoLists(getTodoLists()); };
  const showTodoToast = (text: string, undo?: Todo) => {
    setTodoToast({ text, undo });
    window.clearTimeout((showTodoToast as any).t);
    (showTodoToast as any).t = window.setTimeout(() => setTodoToast(null), 4000);
  };
  const sharedOp = (p: Promise<unknown>) => p.catch((e: any) => { showTodoToast(e?.message || 'Shared list error'); refreshShared(); });
  const sharedIdFor = (listName: string) => sharedLists.find(l => l.label === listName)?.id;
  const saveTodo = (t: Todo) => {
    const target = sharedIdFor(t.list);
    const prev = allTodos.find(x => x.id === t.id);
    if (prev?.shared && prev.shared !== target) { setSharedTodos(list => list.filter(x => x.id !== t.id)); sharedOp(deleteSharedTodo(prev)); }
    if (prev && !prev.shared && target) deleteTodo(t.id);
    if (target) {
      const st: Todo = { ...t, shared: target, updatedAt: Date.now() };
      setSharedTodos(list => [...list.filter(x => x.id !== t.id), st]);
      sharedOp(upsertSharedTodo(st));
      if (prev && !prev.shared) refreshTodos();
    } else {
      const { shared: _s, ...own } = t;
      upsertTodo(own as Todo); refreshTodos();
    }
  };
  const dropTodo = (t: Todo) => {
    if (t.shared) { setSharedTodos(list => list.filter(x => x.id !== t.id)); sharedOp(deleteSharedTodo(t)); }
    else { deleteTodo(t.id); refreshTodos(); }
  };
  const toggleTodo = (t: Todo) => {
    try { navigator.vibrate?.(10); } catch { /* not supported */ }
    if (t.done) { saveTodo({ ...t, done: false, doneAt: undefined }); return; }
    const next = completeTodo(t);
    saveTodo(next);
    showTodoToast(next.done ? `Done: ${t.title}` : `Done. Next on ${new Date(`${next.dueDate}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`, t);
  };
  const undoTodo = () => { if (todoToast?.undo) saveTodo(todoToast.undo); setTodoToast(null); };
  const quickAddTodo = (text: string, defaults: Partial<Todo> = {}) => {
    const p = parseQuickAdd(text, allListNames);
    const now = Date.now();
    const list = p.list || defaults.list || todoLists[0] || 'Personal';
    if (!allListNames.includes(list)) saveTodoLists([...todoLists, list]);
    const dueDate = p.dueDate || defaults.dueDate;
    saveTodo({
      id: generateId(), title: p.title, list, dueDate, time: p.time, remind: !!(p.time && dueDate),
      repeat: p.repeat || 'none', priority: p.priority || 'none', starred: p.starred || !!defaults.starred,
      subtasks: [], done: false, createdAt: now, updatedAt: now,
    });
  };
  // Swipe-to-delete: no question asked, Undo brings it back.
  const swipeDeleteTodo = (t: Todo) => { dropTodo(t); showTodoToast(`Deleted: ${t.title}`, t); };
  const reorderTodos = (ids: string[]) => {
    const now = Date.now();
    saveTodos(getAllTodos().map(t => (ids.includes(t.id) ? { ...t, order: ids.indexOf(t.id), updatedAt: now } : t)));
    sharedTodos.filter(t => ids.includes(t.id) && t.order !== ids.indexOf(t.id)).forEach(t => saveTodo({ ...t, order: ids.indexOf(t.id) }));
    refreshTodos();
  };
  const addTemplate = (tpl: { name: string; items: string[] }) => {
    let name = tpl.name, n = 2;
    while (todoLists.includes(name)) name = `${tpl.name} ${n++}`;
    saveTodoLists([...todoLists, name]);
    const now = Date.now();
    saveTodos([...getAllTodos(), ...tpl.items.map((title, i) => ({ id: generateId(), title, list: name, done: false, priority: 'none' as const, repeat: 'none' as const, subtasks: [], order: i, createdAt: now + i, updatedAt: now }))]);
    refreshTodos();
    showTodoToast(`Added "${name}" with ${tpl.items.length} tasks`);
  };
  const logFocus = (id: string, minutes: number) => {
    const t = allTodos.find(x => x.id === id); if (!t) return;
    const today = todayStr();
    const focus = [...(t.focus || [])];
    const i = focus.findIndex(f => f.date === today);
    if (i >= 0) focus[i] = { ...focus[i], minutes: focus[i].minutes + minutes }; else focus.push({ date: today, minutes });
    saveTodo({ ...t, focus: focus.slice(-120) });
  };
  const makeHabitFromTodo = (t: Todo) => {
    saveTodo(t);
    const freq = t.repeat === 'weekdays' ? [1, 2, 3, 4, 5]
      : t.repeat === 'weekly' && t.dueDate ? [new Date(`${t.dueDate}T00:00`).getDay()]
      : [0, 1, 2, 3, 4, 5, 6];
    convertingTodo.current = t.id;
    setTodoEditing(null);
    setEditingHabit({ title: t.title, time: t.time || '', description: t.notes || '', frequency: freq });
    setIsEditorOpen(true);
  };
  const removeTodo = (id: string) => {
    const t = allTodos.find(x => x.id === id);
    if (!t || !confirm(`Delete "${t.title}"?`)) return;
    dropTodo(t); setTodoEditing(null);
    if (t?.photos?.length) deleteTodoPhotos(t.photos);
  };
  const newTodoList = (): string | null => {
    const name = window.prompt('Name of the new list:')?.trim();
    if (!name) return null;
    if (!allListNames.some(l => l.toLowerCase() === name.toLowerCase())) saveTodoLists([...todoLists, name]);
    refreshTodos();
    return allListNames.find(l => l.toLowerCase() === name.toLowerCase()) || name;
  };
  const renameTodoList = (from: string) => {
    const to = window.prompt(`Rename "${from}" to:`, from)?.trim();
    if (!to || to === from) return;
    if (todoLists.some(l => l.toLowerCase() === to.toLowerCase() && l !== from)) { alert('A list with that name already exists.'); return; }
    saveTodoLists(todoLists.map(l => (l === from ? to : l)));
    const now = Date.now();
    saveTodos(getAllTodos().map(t => (t.list === from ? { ...t, list: to, updatedAt: now } : t)));
    refreshTodos();
  };
  const deleteTodoList = (name: string) => {
    const n = todos.filter(t => t.list === name).length;
    if (!confirm(n ? `Delete the list "${name}" and its ${n} task${n > 1 ? 's' : ''}?` : `Delete the list "${name}"?`)) return;
    const now = Date.now();
    saveTodos(getAllTodos().map(t => (t.list === name && !t.deleted ? { ...t, deleted: true, updatedAt: now } : t)));
    const left = todoLists.filter(l => l !== name);
    saveTodoLists(left.length ? left : ['Personal']);
    refreshTodos();
  };
  // ---- Sharing ----
  const myName = () => currentUser?.name || currentUser?.email?.split('@')[0] || 'Me';
  const shareOwnList = async (name: string) => {
    try {
      const l = await createSharedList(name, myName());
      // Move the list's tasks into the shared list.
      const moving = todos.filter(t => t.list === name);
      for (const t of moving) await upsertSharedTodo({ ...t, shared: l.id, updatedAt: Date.now() });
      const now = Date.now();
      saveTodos(getAllTodos().map(t => (t.list === name && !t.deleted ? { ...t, deleted: true, updatedAt: now } : t)));
      const left = todoLists.filter(x => x !== name);
      saveTodoLists(left.length ? left : ['Personal']);
      refreshTodos();
      todoListsRef.current = left;
      await refreshShared();
      setShareSheet(l.id);
    } catch (e: any) { alert(e?.message || 'Could not share the list.'); }
  };
  const newSharedList = async () => {
    const name = window.prompt('Name of the shared list (e.g. Family shopping):')?.trim();
    if (!name) return;
    try { const l = await createSharedList(name, myName()); await refreshShared(); setShareSheet(l.id); }
    catch (e: any) { alert(e?.message || 'Could not create the list.'); }
  };
  const joinByCode = async (code?: string) => {
    const c = (code ?? window.prompt('Enter the invite code you were sent:') ?? '').trim();
    if (!c) return;
    try { await joinSharedList(c, myName()); await refreshShared(); showTodoToast('Joined the shared list'); openTodoPage(); }
    catch (e: any) { alert(e?.message || 'Could not join the list.'); }
  };
  const renameShared = async (id: string) => {
    const l = sharedLists.find(x => x.id === id); if (!l) return;
    const to = window.prompt(`Rename "${l.name}" for everyone to:`, l.name)?.trim();
    if (!to || to === l.name) return;
    try { await renameSharedList(id, to); await refreshShared(); } catch (e: any) { alert(e?.message); }
  };
  const leaveShared = async (id: string) => {
    const l = sharedLists.find(x => x.id === id); if (!l) return;
    const owner = l.owner_id === currentUser?.id;
    if (!confirm(owner ? `Delete "${l.name}" for everyone? Its tasks are removed for all members.` : `Leave "${l.name}"? You can join again with the invite code.`)) return;
    try { owner ? await deleteSharedList(id) : await leaveSharedList(id); setShareSheet(null); await refreshShared(); }
    catch (e: any) { alert(e?.message); }
  };

  // The to-do page sits on top of Today, so the phone's back button returns to Today.
  const openTodoPage = () => {
    if (activeTab !== 'todo') window.history.pushState({ todo: true }, '');
    setActiveTab('todo'); window.scrollTo({ top: 0 });
  };
  const leaveTodoPage = () => { if (window.history.state?.todo) window.history.back(); else setActiveTab('home'); };

  const getDailyHabits = () => {
    const todayIndex = new Date().getDay();
    return habits
      .filter(h => h.enabled !== false)
      .filter(h => !h.frequency || h.frequency.includes(todayIndex))
      .sort((a, b) => a.time.localeCompare(b.time));
  };

  const activeHabits = getDailyHabits();
  // Only today's habits count: logs of deleted or not-scheduled habits would push "done" past the total.
  const activeIds = new Set(activeHabits.map(h => h.id));
  const distinctCompletedHabits = new Set(logs.filter(l => l.status === HabitStatus.COMPLETED && activeIds.has(l.habitId)).map(l => l.habitId));
  // Skipped habits don't count against today's progress (same rule as Insights).
  const skippedToday = new Set(logs.filter(l => l.status === HabitStatus.SKIPPED && activeIds.has(l.habitId) && !distinctCompletedHabits.has(l.habitId)).map(l => l.habitId)).size;
  const progressBase = activeHabits.length - skippedToday;
  const progress = progressBase > 0 ? Math.min(100, Math.round((distinctCompletedHabits.size / progressBase) * 100)) : 0;

  // Celebrate when a category, or the whole day, becomes all done (not when the app opens already done).
  const [celebration, setCelebration] = useState<CelebrationKind | null>(null);
  const [weatherSky, setWeatherSky] = useState<Sky | null>(null);
  const endCelebration = useCallback(() => setCelebration(null), []);
  const doneSnapshot = useRef<{ key: string; cats: Set<string>; day: boolean } | null>(null);
  useEffect(() => {
    if (!currentUser) return;
    const doneIds = new Set(logs.filter(l => l.status === HabitStatus.COMPLETED).map(l => l.habitId));
    const skipIds = new Set(logs.filter(l => l.status === HabitStatus.SKIPPED).map(l => l.habitId));
    const byCat = new Map<string, Habit[]>();
    activeHabits.forEach(h => byCat.set(h.category, [...(byCat.get(h.category) || []), h]));
    const allDone = (list: Habit[]) => { const c = list.filter(h => doneIds.has(h.id) || !skipIds.has(h.id)); return c.length > 0 && c.every(h => doneIds.has(h.id)); };
    const cats = new Set([...byCat].filter(([, list]) => allDone(list)).map(([name]) => name));
    const day = allDone(activeHabits);
    const key = `${currentUser.id}|${today}`;
    const prev = doneSnapshot.current;
    doneSnapshot.current = { key, cats, day };
    if (!prev || prev.key !== key) return; // first look at this day: nothing to celebrate yet
    const counted = activeHabits.filter(h => doneIds.has(h.id) || !skipIds.has(h.id)).length;
    if (day && !prev.day) {
      if (localStorage.getItem('lc_celebrated_day') === key) return;
      localStorage.setItem('lc_celebrated_day', key);
      const regular = new Set<string>(habits.filter(h => !isMedicineHabit(h)).map(h => h.id));
      setCelebration({ type: 'day', count: counted, streak: regular.size ? getStreakFor(regular, allLogs) : null });
      return;
    }
    const fresh = [...cats].find(c => !prev.cats.has(c));
    if (fresh && byCat.size > 1) setCelebration({ type: 'category', name: fresh, count: byCat.get(fresh)!.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs, habits, today, currentUser]);

  // Water/steps/mood, achievements and the weekly review all read from this.
  const [trackerVersion, setTrackerVersion] = useState(0);
  const [showReview, setShowReview] = useState(false);
  const achInput = React.useMemo<AchievementInput>(() => ({
    habits, logs: allLogs, todos: allTodos, today,
    water: currentUser ? getTrackerValues('water') : {}, steps: currentUser ? getTrackerValues('steps') : {}, mood: currentUser ? getTrackerValues('mood') : {},
    goals: currentUser ? getTrackerGoals() : { water: 8, steps: 8000 },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [habits, allLogs, allTodos, today, trackerVersion, currentUser]);

  // Unlocking a badge or a new level shows a celebration (once per device; the first look is silent).
  useEffect(() => {
    if (!currentUser || !habits.length && !allTodos.length) return;
    const t = window.setTimeout(() => {
      const { badges, level } = computeAchievements(achInput);
      const key = `lc_${currentUser.id}_badges_seen`;
      const earned = badges.filter(b => b.earned).map(b => b.id);
      let seen: { ids: string[]; level: number } | null = null;
      try { seen = JSON.parse(localStorage.getItem(key) || 'null'); } catch { /* ignore */ }
      try { localStorage.setItem(key, JSON.stringify({ ids: earned, level: level.level })); } catch { /* private mode */ }
      if (!seen) return;
      const fresh = badges.filter(b => b.earned && !seen!.ids.includes(b.id));
      if (fresh.length) {
        const b = fresh[fresh.length - 1];
        setCelebration(c => c ?? { type: 'badge', emoji: b.emoji, title: b.title, desc: fresh.length > 1 ? `${b.desc} · and ${fresh.length - 1} more badge${fresh.length > 2 ? 's' : ''}` : b.desc });
      } else if (level.level > seen.level) {
        setCelebration(c => c ?? { type: 'badge', emoji: '⭐', title: `Level ${level.level}: ${level.name}`, desc: `${level.xp.toLocaleString()} XP earned. Keep it up!`, level: level.level });
      }
    }, 900);
    return () => window.clearTimeout(t);
  }, [achInput, currentUser]);

  // Bottom bar: sliding active pill, hide on scroll down / show on scroll up, tap feedback.
  const navBarRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const [navHidden, setNavHidden] = useState(false);
  useLayoutEffect(() => {
    // offsetLeft/offsetWidth are relative to the bar and ignore the tap-scale transform.
    const place = () => {
      const bar = navBarRef.current, el = tabRefs.current[activeTab === 'todo' ? 'home' : activeTab];
      if (!bar || !el) return setPill(null);
      setPill(p => (p && p.left === el.offsetLeft && p.width === el.offsetWidth ? p : { left: el.offsetLeft, width: el.offsetWidth }));
    };
    place();
    // Styles and the web font arrive after the first paint on a refresh, which changes tab widths:
    // re-measure whenever the bar or any tab changes size, and once fonts are ready.
    const ro = new ResizeObserver(place);
    if (navBarRef.current) ro.observe(navBarRef.current);
    Object.values(tabRefs.current).forEach(t => { if (t) ro.observe(t as HTMLButtonElement); });
    document.fonts?.ready.then(place).catch(() => {});
    window.addEventListener('resize', place);
    return () => { ro.disconnect(); window.removeEventListener('resize', place); };
  }, [activeTab, currentUser, authReady]);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY, dy = y - last;
      if (Math.abs(dy) < 8) return;
      setNavHidden(dy > 0 && y > 120 && y + window.innerHeight < document.documentElement.scrollHeight - 40);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => { setNavHidden(false); }, [activeTab]);
  useEffect(() => {
    const onPop = () => setActiveTab(t => (t === 'todo' ? 'home' : t));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const tap = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };

  if (recovering) return <AuthScreen initialView="reset" onPasswordUpdated={() => { setRecovering(false); alert('Password updated.'); }} />;
  if (!authReady) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-dark text-slate-400">
        <Loader2 size={28} className="animate-spin text-primary" />
        <p className="text-sm font-medium">Loading your routine…</p>
      </div>
    );
  }
  if (!currentUser) return <AuthScreen />;

  const hour = new Date().getHours();
  // Greeting, quote and header scene follow the device clock (its own time zone) and change live.
  const dayPart: DayPart = dayPartOf();
  const greeting = greetingFor(dayPart);
  const quoteKey = `${getLocalDate()}|${dayPart}`;
  const quote = quoteHiddenFor === quoteKey ? null : quoteOfTheDay(new Date(), dayPart);
  const hideQuote = () => { localStorage.setItem('lc_quote_hidden', quoteKey); setQuoteHiddenFor(quoteKey); };
  const doneCount = distinctCompletedHabits.size;
  // Streak counts regular habits only; medicines show how many doses were taken this week.
  const regularIds = new Set<string>(habits.filter(h => !isMedicineHabit(h)).map(h => h.id));
  const overallStreak = regularIds.size ? getStreakFor(regularIds, allLogs) : null;
  const medAdherence = getMedicineAdherence(habits, allLogs);
  const nowHHMM = `${String(hour).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const minutesOf = (t: string) => parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5), 10);
  const isOverdue = (h: Habit) => minutesOf(nowHHMM) - minutesOf(h.time) >= 30;
  const missedMedsToday = activeHabits.filter(h => isMedicineHabit(h) && isOverdue(h)
    && !logs.some(l => l.habitId === h.id && (l.status === HabitStatus.COMPLETED || l.status === HabitStatus.SKIPPED))).length;
  // Header reads by what the person actually tracks today: medicines as doses taken, others as done.
  const isDoneToday = (h: Habit) => distinctCompletedHabits.has(h.id);
  const isSkippedToday = (h: Habit) => !isDoneToday(h) && logs.some(l => l.habitId === h.id && l.status === HabitStatus.SKIPPED);
  const todayMeds = activeHabits.filter(isMedicineHabit);
  const todayOther = activeHabits.filter(h => !isMedicineHabit(h));
  const countLine = (list: Habit[], noun: string, verb: string) => {
    const counted = list.filter(h => !isSkippedToday(h));
    const done = counted.filter(isDoneToday).length;
    if (counted.length === 0) return `All ${noun} skipped`;
    if (done === counted.length) return `All ${counted.length} ${noun} ${verb}`;
    return `${done} of ${counted.length} ${noun} ${verb}`;
  };
  const headerChips: { key: string; icon?: React.ReactNode; text: string }[] = [];
  if (todayMeds.length) headerChips.push({ key: 'meds', icon: <Pill size={13} className="text-rose-200" />, text: countLine(todayMeds, todayMeds.length === 1 ? 'medicine' : 'medicines', 'taken') });
  if (todayOther.length) headerChips.push({ key: 'other', icon: <CheckCheck size={13} className="text-emerald-200" />, text: countLine(todayOther, todayOther.length === 1 ? 'habit' : 'habits', 'done') });
  if (skippedToday > 0) headerChips.push({ key: 'skip', text: `${skippedToday} skipped` });
  if (!online || syncStatus === 'offline') headerChips.unshift({ key: 'offline', icon: <CloudOff size={13} className="text-amber-200" />, text: 'Offline · changes sync later' });
  const ringLabel = todayMeds.length && !todayOther.length ? 'taken' : 'done';
  const doneAtOf = (h: Habit) => logs.filter(l => l.habitId === h.id && l.status === HabitStatus.COMPLETED).reduce((m, l) => Math.min(m, l.timestamp), Infinity);
  const statusOfHabit = (h: Habit) => {
    const done = logs.some(l => l.habitId === h.id && l.status === HabitStatus.COMPLETED);
    return done ? HabitStatus.COMPLETED : logs.find(l => l.habitId === h.id)?.status;
  };
  // Today's categories, in the user's category order.
  const catOrder = categories.map(c => c.name);
  const todayCategories = [...new Set<string>(activeHabits.map(h => h.category))]
    .sort((a, b) => (catOrder.indexOf(a) + 1 || 999) - (catOrder.indexOf(b) + 1 || 999));
  const currentCategory = openCategory && todayCategories.includes(openCategory) ? openCategory : null;
  const showTimeline = homeView === 'timeline' && !currentCategory;
  const showCategoryTiles = !currentCategory && todayCategories.length > 1;
  const listHabits = currentCategory ? activeHabits.filter(h => h.category === currentCategory) : activeHabits;
  const categorySummaries: CategorySummary[] = todayCategories.map(name => {
    const list = activeHabits.filter(h => h.category === name);
    const st = list.map(statusOfHabit);
    const next = list.find(h => !statusOfHabit(h) && h.time >= nowHHMM);
    return {
      name,
      total: list.length,
      done: st.filter(x => x === HabitStatus.COMPLETED).length,
      skipped: st.filter(x => x === HabitStatus.SKIPPED).length,
      missed: list.filter(h => !statusOfHabit(h) && isOverdue(h)).length,
      next: next ? { title: next.title, time: next.time } : undefined,
    };
  });
  const editHabit = (h: Habit) => { setEditingHabit(h); setIsEditorOpen(true); };
  const endSelect = () => { setSelectingCats(false); setSelectedCats(new Set()); };
  const toggleCat = (name: string) => setSelectedCats(prev => { const n = new Set(prev); n.has(name) ? n.delete(name) : n.add(name); return n; });
  const editCat = (name: string) => { endSelect(); setOpenCategory(name); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const renameCat = (name: string) => {
    const next = window.prompt(`Rename "${name}" to:`, name)?.trim();
    if (!next || next === name) return;
    try {
      const id = getCategoryIdByName(name);
      if (id) updateCategory(id, next);
      else saveHabits(getHabits().map(h => (h.category === name ? { ...h, category: next } : h)));
    } catch (e: any) { alert(e?.message || 'Could not rename'); return; }
    refreshHabits(); endSelect();
  };
  const deleteCats = () => {
    const names = [...selectedCats];
    const doomed = getHabits().filter(h => names.includes(h.category));
    if (!doomed.length) return;
    if (!confirm(`Delete ${doomed.length} habit${doomed.length > 1 ? 's' : ''} in ${names.join(', ')}? Past history stays.`)) return;
    const left = getHabits().filter(h => !names.includes(h.category));
    setHabits(left); saveHabits(left); endSelect();
  };
  const pendingHabits = activeHabits.filter(h => !logs.some(l => l.habitId === h.id));
  const nextHabit = pendingHabits.filter(h => !currentCategory || h.category === currentCategory).find(h => h.time >= `${String(hour).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`);
  const ringR = 34, ringC = 2 * Math.PI * ringR;

  const navItems = [
    { id: 'home', label: 'Today', icon: Home },
    { id: 'history', label: 'History', icon: CalendarDays },
    { id: 'dashboard', label: 'Insights', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ] as const;

  const openNewHabit = () => { setEditingHabit({}); setIsEditorOpen(true); };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-slate-50 dark:bg-dark w-full transition-colors duration-300">
      {activeTab === 'home' && (
        <header className={`sky sky-${dayPart} relative overflow-hidden px-5 pt-12 pb-8 text-white rounded-b-[2rem] shadow-lift`}>
          <HeaderScene part={dayPart} sky={weatherSky} />
          <div className="relative max-w-2xl mx-auto">
            <div className="flex justify-between items-start gap-4">
              <div className="min-w-0">
                <p className="text-white/70 text-xs font-semibold uppercase tracking-widest">
                  {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                </p>
                <h1 className="mt-1.5 text-[26px] font-bold tracking-tight leading-tight">
                  {greeting}, {currentUser.name.split(' ')[0]}
                </h1>
                <HeaderLive onSky={setWeatherSky} />
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
                  {headerChips.map(c => (
                    <span key={c.key} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur">
                      {c.icon}{c.text}
                    </span>
                  ))}
                  {overallStreak !== null && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur">
                      <Flame size={13} className="text-amber-300" /> {overallStreak} day streak
                    </span>
                  )}
                  {medAdherence && (
                    <span title={`${medAdherence.taken} of ${medAdherence.due} doses taken in the last 7 days`} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur">
                      <Pill size={13} className="text-rose-200" /> This week {medAdherence.pct}% of doses
                    </span>
                  )}
                </div>
              </div>
              <div className="relative h-20 w-20 shrink-0">
                <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
                  <circle cx="40" cy="40" r={ringR} stroke="rgba(255,255,255,0.18)" strokeWidth="7" fill="none" />
                  <circle cx="40" cy="40" r={ringR} stroke="white" strokeWidth="7" fill="none" strokeLinecap="round"
                    strokeDasharray={ringC} strokeDashoffset={ringC - (ringC * progress) / 100} className="transition-all duration-1000 ease-out" />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-bold leading-none">{progress}%</span>
                  <span className="text-[9px] font-semibold uppercase tracking-wider text-white/70 mt-0.5">{ringLabel}</span>
                </div>
              </div>
            </div>
            {quote && (
              <div key={quoteKey} className={`quote-card quote-${dayPart} mt-6 flex items-start gap-3 rounded-2xl p-4 ring-1 ring-white/20 backdrop-blur-md`}>
                <div className="min-w-0 flex-1"><p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">Quote of the day</p>
                <p className="text-[15px] font-medium leading-relaxed text-white">
                  “{quote.quote}”{quote.author && <span className="block mt-1.5 text-xs font-semibold text-white/70">— {quote.author}</span>}
                </p></div>
                <button onClick={hideQuote} aria-label="Dismiss quote" className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"><X size={14} /></button>
              </div>
            )}
          </div>
        </header>
      )}

      <main className="flex-1 px-4 sm:px-6 py-6 overflow-y-auto w-full max-w-2xl mx-auto pb-32">
        {activeTab === 'home' && (
           <div className="space-y-4 h-full">
              {/* Inside a habit category, show only that category's habits. */}
              {!currentCategory && <HomeTodoCard todos={allTodos} onOpenPage={openTodoPage} onToggle={toggleTodo} onOpen={t => setTodoEditing(t)} onDelete={swipeDeleteTodo}
                onQuickAdd={text => quickAddTodo(text, { dueDate: todayStr() })} />}
              {!currentCategory && (() => {
                const wd = new Date().getDay();
                const plan = getSettings().weekPlans?.[weekStartOf(today)];
                const focusHabits = (plan?.focus || []).map(id => habits.find(h => h.id === id)).filter((h): h is Habit => !!h);
                if (!(wd === 0 || wd === 6 || wd === 1) && !focusHabits.length) return null;
                return (
                  <button onClick={() => setShowReview(true)} className="surface flex w-full items-center gap-3 p-3.5 text-left transition active:scale-[0.99]">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-lg text-white">🗓️</div>
                    <div className="min-w-0 flex-1">
                      {focusHabits.length ? (<>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-300">This week's focus</p>
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{focusHabits.map(h => h.title).join(' · ')}</p>
                      </>) : (<>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{wd === 1 ? 'Last week in review' : 'Your week in review'}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">See how it went and plan next week</p>
                      </>)}
                    </div>
                    <span className="text-xs font-bold text-violet-600 dark:text-violet-300">Review</span>
                  </button>
                );
              })()}
              {!currentCategory && <TrackersCard today={today} onChange={() => setTrackerVersion(v => v + 1)} />}
              {activeHabits.length > 0 ? (
                <>
                    {nextHabit && (
                      <div className="surface flex items-center gap-3 px-4 py-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400"><Bell size={16} /></div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Up next</p>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{nextHabit.title}</p>
                        </div>
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">{nextHabit.time}</span>
                      </div>
                    )}
                    {currentCategory ? (
                      <div className="flex items-center gap-2 pt-2">
                        <button onClick={() => setOpenCategory(null)} aria-label="Back to all categories" className="icon-btn"><ArrowLeft size={18} /></button>
                        <h2 className="flex-1 truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">{currentCategory}</h2>
                        <button onClick={() => { setEditingHabit({ category: currentCategory, frequency: [0, 1, 2, 3, 4, 5, 6] }); setIsEditorOpen(true); }} className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-100 dark:bg-primary/15 dark:text-primary-400 transition active:scale-95">
                          <Plus size={14} strokeWidth={2.5} /> Add
                        </button>
                      </div>
                    ) : (
                      <div className="flex justify-between items-center gap-2 px-1 pt-2">
                        <h2 className="section-title flex-1">{selectingCats ? `${selectedCats.size} selected` : showTimeline ? "Today's plan" : "Today's routine"}</h2>
                        {!selectingCats && (
                          <div className="flex rounded-full bg-slate-100 p-0.5 text-[11px] font-bold dark:bg-white/[0.06]" role="tablist" aria-label="Today view">
                            {(['routine', 'timeline'] as const).map(v => (
                              <button key={v} role="tab" aria-selected={homeView === v} onClick={() => { setHomeView(v); localStorage.setItem('lc_home_view', v); }}
                                className={`rounded-full px-2.5 py-1 transition ${homeView === v ? 'bg-white text-slate-900 shadow-sm dark:bg-card dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                                {v === 'routine' ? 'Routine' : 'Timeline'}
                              </button>
                            ))}
                          </div>
                        )}
                        {showCategoryTiles && !showTimeline && (
                          <button onClick={() => selectingCats ? endSelect() : setSelectingCats(true)} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-200 transition active:scale-95">
                            {selectingCats ? 'Cancel' : <><ListChecks size={14} strokeWidth={2.5} /> Select</>}
                          </button>
                        )}

                      </div>
                    )}
                    {showTimeline ? (
                      <TodayTimeline habits={activeHabits} statusOf={statusOfHabit} kindOf={h => getCategoryKind(h.category, categories)} isMedicine={isMedicineHabit}
                        todos={allTodos} onTodoToggle={toggleTodo} onTodoOpen={t => setTodoEditing(t)}
                        onHabitDone={(h, done) => handleHabitAction(h.id, done ? HabitStatus.COMPLETED : HabitStatus.PENDING)}
                        onHabitOpen={h => { setHomeView('routine'); localStorage.setItem('lc_home_view', 'routine'); setOpenCategory(h.category); }} />
                    ) : (<>
                    {showCategoryTiles && <CategoryTiles items={categorySummaries} onOpen={name => { setOpenCategory(name); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                      selecting={selectingCats} selected={selectedCats} onToggle={toggleCat}
                      onLongPress={name => { setSelectingCats(true); setSelectedCats(new Set([name])); }} />}
                    {showCategoryTiles && !selectingCats && <p className="-mt-1 px-1 text-center text-[11px] text-slate-400">Tap to open · hold or use Select to edit or delete</p>}
                    {showCategoryTiles && selectingCats && <div aria-hidden className="h-20" />}
                    {showCategoryTiles && selectingCats && (
                      <div className="fixed inset-x-0 bottom-24 z-40 px-4 animate-in slide-in-from-bottom-4">
                        <div className="surface mx-auto flex max-w-md items-center gap-2 !rounded-2xl p-2 !shadow-2xl">
                          <button disabled={selectedCats.size !== 1} onClick={() => editCat([...selectedCats][0])} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                            <ListChecks size={16} /> Edit habits
                          </button>
                          <button disabled={selectedCats.size !== 1} onClick={() => renameCat([...selectedCats][0])} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-white/[0.06]">
                            <Pencil size={16} /> Rename
                          </button>
                          <button disabled={selectedCats.size === 0} onClick={deleteCats} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-50 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-40 dark:bg-red-500/10 dark:text-red-400">
                            <Trash2 size={16} /> Delete
                          </button>
                        </div>
                      </div>
                    )}
                    {!showCategoryTiles && (
                    <>
                    {currentCategory && <p className="-mt-1 px-1 text-xs text-slate-400">Tap a habit to edit or delete it.</p>}
                    <div className="space-y-3.5">
                      {groupByTime(listHabits).map(({ time, items }, gi) => {
                        const statusOf = statusOfHabit;
                        const doneN = items.filter(h => statusOf(h) === HabitStatus.COMPLETED).length;
                        const skippedN = items.filter(h => statusOf(h) === HabitStatus.SKIPPED).length;
                        const pendingSimple = items.filter(h => !statusOf(h) && getCategoryKind(h.category, categories) === 'simple');
                        const allDone = doneN > 0 && doneN + skippedN === items.length;
                        return (
                          items.length === 1 ? (
                            <section key={time} className={`surface row-in overflow-hidden p-1.5 transition-colors duration-500 ${allDone ? '!border-emerald-200 dark:!border-emerald-500/25' : ''}`} style={{ animationDelay: `${Math.min(gi, 8) * 40}ms` }}>
                              <ul>
                                {items.map(habit => {
                                  const habitLogs = logs.filter(l => l.habitId === habit.id && l.status === HabitStatus.COMPLETED);
                                  return (
                                    <HabitRow key={habit.id} index={0} timeBadge={time} onEdit={editHabit} isMedicine={isMedicineHabit(habit)} doneAt={Number.isFinite(doneAtOf(habit)) ? doneAtOf(habit) : undefined} overdue={!statusOf(habit) && isOverdue(habit)} habit={habit} kind={getCategoryKind(habit.category, categories)} streak={getHabitStreak(habit, allLogs)} status={statusOf(habit)} logs={habitLogs} loggedValue={habitLogs.reduce((sum, l) => sum + (l.value || 0), 0)} onAction={handleHabitAction} onUpdateLog={handleUpdateLog} onDeleteLog={handleDeleteLog} />
                                  );
                                })}
                              </ul>
                            </section>
                          ) : (
                          <section key={time} className={`surface row-in overflow-hidden transition-colors duration-500 ${allDone ? '!border-emerald-200 dark:!border-emerald-500/25' : ''}`} style={{ animationDelay: `${Math.min(gi, 8) * 40}ms` }}>
                            <header className="flex items-center gap-3 px-3.5 pb-1.5 pt-3">
                              <div className={`flex h-9 min-w-[3.25rem] items-center justify-center rounded-xl px-2 text-[13px] font-bold tabular-nums transition-colors duration-500 ${allDone ? 'bg-emerald-500 text-white' : 'bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400'}`}>{time}</div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">{partOfDay(time)}</p>
                                <p className="text-[11px] font-medium text-slate-400">{allDone ? 'All done' : `${doneN} of ${items.length} done`}</p>
                              </div>
                              {pendingSimple.length >= 2 && (
                                <button onClick={() => pendingSimple.forEach((h, k) => window.setTimeout(() => handleHabitAction(h.id, HabitStatus.COMPLETED), k * 120))}
                                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 active:scale-95 dark:bg-emerald-500/10 dark:text-emerald-300">
                                  <CheckCheck size={14} /> Done all
                                </button>
                              )}
                            </header>
                            <ul className="space-y-1 p-1.5 pt-0">
                              {items.map((habit, i) => {
                                const habitLogs = logs.filter(l => l.habitId === habit.id && l.status === HabitStatus.COMPLETED);
                                const totalValue = habitLogs.reduce((sum, l) => sum + (l.value || 0), 0);
                                return (
                                  <HabitRow key={habit.id} index={i} onEdit={editHabit} isMedicine={isMedicineHabit(habit)} doneAt={Number.isFinite(doneAtOf(habit)) ? doneAtOf(habit) : undefined} overdue={!statusOf(habit) && isOverdue(habit)} habit={habit} kind={getCategoryKind(habit.category, categories)} streak={getHabitStreak(habit, allLogs)} status={statusOf(habit)} logs={habitLogs} loggedValue={totalValue} onAction={handleHabitAction} onUpdateLog={handleUpdateLog} onDeleteLog={handleDeleteLog} />
                                );
                              })}
                            </ul>
                          </section>
                          )
                        );
                      })}
                    </div>
                    </>
                    )}
                    </>)}
                </>
              ) : (
                 <div className="surface flex flex-col items-center justify-center text-center px-6 py-14 mt-2 animate-in fade-in zoom-in duration-300">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400 mb-5"><Sparkles size={28} /></div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">Build your daily routine</h2>
                    <p className="mt-1.5 max-w-xs text-sm text-slate-500 dark:text-slate-400">Add the habits you want to keep. We'll remind you at the right time and track your streaks.</p>
                    <button onClick={openNewHabit} className="btn-primary mt-6"><Plus size={18} strokeWidth={2.5} /> Add your first habit</button>
                 </div>
              )}
           </div>
        )}
        {activeTab === 'todo' && (
          <Suspense fallback={<TabLoading />}>
            <TodoScreen todos={allTodos} lists={allListNames} sharedLists={sharedLists} myId={currentUser.id} addSignal={todoAddSignal} onBack={leaveTodoPage} onToggle={toggleTodo} onSave={saveTodo}
              onEdit={t => setTodoEditing(t)} onQuickAdd={quickAddTodo}
              onClearCompleted={ids => { deleteTodoPhotos(allTodos.filter(t => ids.includes(t.id) && !t.shared).flatMap(t => t.photos || [])); sharedTodos.filter(t => ids.includes(t.id)).forEach(dropTodo); const now = Date.now(); saveTodos(getAllTodos().map(t => (ids.includes(t.id) ? { ...t, deleted: true, updatedAt: now } : t))); refreshTodos(); }}
              onNewList={newTodoList} onRenameList={renameTodoList} onDeleteList={deleteTodoList}
              onDelete={swipeDeleteTodo} onReorder={reorderTodos} onTemplate={addTemplate}
              onShareList={shareOwnList} onNewShared={newSharedList} onJoin={() => joinByCode()} onInvite={id => setShareSheet(id)} onRenameShared={renameShared} onLeaveShared={leaveShared} />
          </Suspense>
        )}
        {activeTab === 'dashboard' && <Suspense fallback={<TabLoading />}><Dashboard habits={habits} categories={categories} input={achInput} onOpenReview={() => setShowReview(true)} /></Suspense>}
        {activeTab === 'history' && <Suspense fallback={<TabLoading />}><HistoryScreen habits={habits} /></Suspense>}
        {activeTab === 'settings' && (<Suspense fallback={<TabLoading />}>
            <SettingsScreen
                user={currentUser} habits={habits} themeMode={themeMode} darkMode={darkMode} onChangeTheme={changeTheme} onProfileChanged={updateProfile} onLogout={handleLogout}
                onDeleteAccount={handleDeleteAccount} onDataRestored={() => { loadUserData(); setTrackerVersion(v => v + 1); }} syncStatus={syncStatus}
                notificationsOn={notificationsOn} onToggleNotifications={toggleNotifications} onTestReminder={sendTestReminder} onDigestChanged={() => setDigestVersion(v => v + 1)}
                onCategoriesChanged={refreshHabits}
                onOpenEditor={(habit) => { setEditingHabit(habit || {}); setIsEditorOpen(true); }}
            />
        </Suspense>)}
      </main>

      <nav className={`fixed bottom-0 inset-x-0 z-30 px-4 pb-[max(env(safe-area-inset-bottom),12px)] pointer-events-none transition-transform duration-300 ease-out ${navHidden ? 'translate-y-[calc(100%+12px)]' : ''}`}>
        <div ref={navBarRef} className="relative pointer-events-auto mx-auto flex max-w-md items-center justify-between rounded-2xl border border-slate-200/70 bg-white/85 p-1.5 shadow-[0_8px_30px_-8px_rgba(15,23,42,0.25)] backdrop-blur-xl dark:border-white/[0.08] dark:bg-card/85">
            {/* One pill that slides to the active tab */}
            {pill && (
              <span aria-hidden className="pointer-events-none absolute top-1.5 bottom-1.5 rounded-xl bg-primary-50 transition-[left,width] duration-300 ease-[cubic-bezier(.3,.8,.3,1)] dark:bg-primary/15" style={{ left: pill.left, width: pill.width }}>
              </span>
            )}
            {navItems.map(({ id, label, icon: Icon }, i) => {
                const active = activeTab === id || (id === 'home' && activeTab === 'todo');
                const badge = id === 'home' ? missedMedsToday : 0;
                const tab = (
                  <button key={id} ref={el => { tabRefs.current[id] = el; }} onClick={() => { tap(); setActiveTab(id); }} aria-label={badge ? `${label}, ${badge} missed medicine${badge > 1 ? 's' : ''}` : label} aria-current={active ? 'page' : undefined}
                    className={`relative z-[1] flex flex-1 flex-col items-center gap-1 rounded-xl pt-2 pb-2.5 transition-[color,transform] duration-200 active:scale-90 ${active ? 'text-primary dark:text-primary-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}>
                    <span className="relative">
                      <Icon size={20} strokeWidth={active ? 2.4 : 2} className={`transition-transform duration-300 ${active ? '-translate-y-px scale-110' : ''}`} />
                      {badge > 0 && <span className="badge-pop absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white dark:ring-card">{badge}</span>}
                    </span>
                    <span className="text-[10px] font-semibold">{label}</span>
                  </button>
                );
                if (i !== Math.floor(navItems.length / 2)) return tab;
                return (
                  <React.Fragment key={id}>
                    <div className="relative flex w-[4.75rem] shrink-0 flex-col items-center self-stretch">
                      <button onClick={() => { tap(12); if (activeTab === 'todo') { setTodoAddSignal(n => n + 1); return; } setEditingHabit(currentCategory ? { category: currentCategory, frequency: [0, 1, 2, 3, 4, 5, 6] } : {}); setIsEditorOpen(true); }}
                        aria-label={activeTab === 'todo' ? 'New task' : 'New habit'}
                        className="nav-add group absolute top-1/2 -translate-y-1/2 flex h-[3.4rem] w-[3.4rem] items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 via-primary-600 to-violet-600 text-white shadow-[0_8px_20px_-6px_rgba(79,70,229,0.7),inset_0_1px_0_rgba(255,255,255,0.35)] transition duration-200 hover:shadow-[0_12px_28px_-6px_rgba(79,70,229,0.8),inset_0_1px_0_rgba(255,255,255,0.35)] active:scale-90">
                        <Plus size={28} strokeWidth={2.6} className="transition-transform duration-300 group-hover:rotate-90 group-active:rotate-90" />
                      </button>
                    </div>
                    {tab}
                  </React.Fragment>
                );
            })}
        </div>
      </nav>

      {isEditorOpen && <HabitEditor key={editorKey} initialHabit={editingHabit} onSave={saveHabit} onDelete={deleteHabit} onClose={() => { setIsEditorOpen(false); convertingTodo.current = null; }} onCategoriesChanged={refreshHabits} />}

      {todoEditing && (
        <TodoEditor key={todoEditing.id || 'new'} initial={todoEditing} lists={allListNames} folderFor={list => { const id = sharedIdFor(list); return id ? `shared/${id}` : undefined; }} onClose={() => setTodoEditing(null)}
          onSave={t => { saveTodo(t); setTodoEditing(null); }} onDelete={removeTodo} onNewList={newTodoList}
          onFocus={t => { saveTodo(t); setTodoEditing(null); setFocusTodo(t); }} onMakeHabit={makeHabitFromTodo} />
      )}

      {!focusTodo && (() => {
        // A focus timer that was hidden while running: a pill to get back to it.
        let f: { todoId: string; endsAt: number | null } | null = null;
        try { f = JSON.parse(localStorage.getItem('lc_focus_timer') || 'null'); } catch { /* ignore */ }
        const t = f?.endsAt ? allTodos.find(x => x.id === f!.todoId) : undefined;
        if (!t) return null;
        const over = f!.endsAt! <= Date.now();
        return (
          <button onClick={() => setFocusTodo(t)} className="fixed bottom-28 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-xl shadow-indigo-500/30 active:scale-95">
            <span className={`h-2 w-2 rounded-full ${over ? 'bg-emerald-300' : 'animate-pulse bg-white'}`} />
            {over ? 'Focus done · tap' : `Focus · ${new Date(f!.endsAt!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
          </button>
        );
      })()}

      {focusTodo && (
        <FocusTimer todo={allTodos.find(t => t.id === focusTodo.id) || focusTodo} onClose={() => setFocusTodo(null)}
          onLog={m => logFocus(focusTodo.id, m)}
          onDone={() => { const t = allTodos.find(x => x.id === focusTodo.id); if (t && !t.done) toggleTodo(t); setFocusTodo(null); }} />
      )}

      {shareSheet && sharedLists.find(l => l.id === shareSheet) && (
        <ShareListSheet list={sharedLists.find(l => l.id === shareSheet)!} myId={currentUser.id} onClose={() => setShareSheet(null)}
          onChanged={refreshShared} onLeave={() => leaveShared(shareSheet)} onRename={() => renameShared(shareSheet)} />
      )}

      {todoToast && (
        <div role="status" className="fixed inset-x-0 bottom-28 z-[60] flex justify-center px-4 animate-in slide-in-from-bottom-4">
          <div className="flex max-w-sm items-center gap-3 rounded-2xl bg-slate-900 py-2.5 pl-4 pr-2 text-sm font-medium text-white shadow-2xl dark:bg-white dark:text-slate-900">
            <CheckCheck size={16} className="shrink-0 text-emerald-400 dark:text-emerald-600" />
            <span className="min-w-0 flex-1 truncate">{todoToast.text}</span>
            {todoToast.undo && <button onClick={undoTodo} className="rounded-lg px-2.5 py-1 text-xs font-bold text-primary-200 hover:bg-white/10 dark:text-primary">Undo</button>}
          </div>
        </div>
      )}

      {showReview && <Suspense fallback={null}><WeeklyReview input={achInput} habits={habits} onClose={() => setShowReview(false)} onPlanSaved={() => setTrackerVersion(v => v + 1)} /></Suspense>}

      {celebration && <Celebration kind={celebration} onDone={endCelebration} />}

      {reminderBanner && (
        <div className="fixed top-4 left-4 right-4 z-[70] max-w-md mx-auto surface !rounded-2xl !shadow-2xl p-4 flex items-center gap-3 animate-in slide-in-from-top-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-secondary text-white"><Bell size={18} /></div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{reminderBanner.id.startsWith('todo:digest') ? '' : reminderBanner.id.startsWith('todo:') ? 'To-do: ' : 'Time for '}{reminderBanner.title}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{reminderBanner.description || (reminderBanner.time ? `Scheduled at ${reminderBanner.time}` : 'Reminder')}</p>
          </div>
          <button onClick={() => { const isTodo = reminderBanner.id.startsWith('todo:'); setReminderBanner(null); if (isTodo) openTodoPage(); else setActiveTab('home'); }} className="text-xs font-bold text-primary dark:text-primary-400 px-2 py-1">View</button>
          <button onClick={() => setReminderBanner(null)} aria-label="Dismiss" className="icon-btn !h-7 !w-7"><X size={16} /></button>
        </div>
      )}
    </div>
  );
}
