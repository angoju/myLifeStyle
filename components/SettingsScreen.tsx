
import React, { useEffect, useState, lazy, Suspense } from 'react';
import { checkIsAdmin } from '../services/adminService';
import { getNotificationPermission } from '../services/reminderService';
import PushSetting from './PushSetting';
import DigestSetting from './DigestSetting';
import { User, Habit, ThemeMode } from '../types';
import ProfileSheet, { Avatar } from './ProfileSheet';
import { Bell, Moon, LogOut, ChevronRight, Plus, UserX, Layers, Upload, ListChecks, Cloud, CloudOff, RefreshCw, ShieldCheck, ChevronDown, Pencil, Sunrise, Sun, Sunset, MoonStar, SunMoon, Shield } from 'lucide-react';
import { getHabitIcon } from './HabitCard';
import { TimeSheet, ItemSheet, CategorySheet } from './HabitActions';
import ImportDialog from './ImportDialog';
import type { SyncStatus } from '../services/syncService';
import { formatFrequency } from '../constants';
import CategoryManager from './CategoryManager';
import { BackupSheet, DeleteAccountSheet } from './DataSheets';
import { DatabaseBackup, CalendarDays } from 'lucide-react';
const CalendarSheet = lazy(() => import('./CalendarSheet'));

// Only admins ever open this, so it loads on demand.
const AdminScreen = lazy(() => import('./AdminScreen'));

interface SettingsScreenProps {
  user: User;
  habits: Habit[];
  themeMode: ThemeMode;
  darkMode: boolean;
  onChangeTheme: (mode: ThemeMode) => void;
  onProfileChanged: (patch: Partial<User>) => void;
  onLogout: () => void;
  onOpenEditor: (habit?: Partial<Habit>) => void;
  notificationsOn: boolean;
  onToggleNotifications: () => void;
  onTestReminder: () => void;
  onDigestChanged?: () => void;
  onCategoriesChanged: () => void;
  onDeleteAccount: () => Promise<void>;
  onDataRestored: () => void;
  syncStatus: SyncStatus;
}

// One chip per dose/time, tinted by part of the day.
const doseTone = (time: string) => {
  const h = parseInt(time.slice(0, 2), 10);
  if (h < 12) return { Icon: Sunrise, cls: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/25' };
  if (h < 17) return { Icon: Sun, cls: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-500/25' };
  if (h < 20) return { Icon: Sunset, cls: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/25' };
  return { Icon: MoonStar, cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/25' };
};
const groupByName = (list: Habit[]) => {
  const m = new Map<string, Habit[]>();
  list.forEach(h => { const k = h.title.trim().toLowerCase(); m.set(k, [...(m.get(k) || []), h]); });
  return [...m.entries()].map(([name, doses]) => ({ name, doses: doses.sort((a, b) => a.time.localeCompare(b.time)) }))
    .sort((a, b) => a.doses[0].time.localeCompare(b.doses[0].time));
};
const timesLabel = (n: number) => (n === 1 ? 'Once a day' : n === 2 ? 'Twice a day' : n === 3 ? '3 times a day' : `${n} times a day`);
// "1 tablet, morning dose (twice a day)" -> "1 tablet": the chips already say when and how often.
const shortNote = (d = '') => d.replace(/\(?\b(once|twice|thrice|\d+ times) a day\)?/gi, '').replace(/\b(morning|afternoon|evening|night) dose\b/gi, '').replace(/\s*,\s*(,\s*)*/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '');

const SettingsScreen: React.FC<SettingsScreenProps> = ({ user, habits, themeMode, darkMode, onChangeTheme, onProfileChanged, onLogout, onOpenEditor, notificationsOn, onToggleNotifications, onTestReminder, onDigestChanged, onCategoriesChanged, onDeleteAccount, onDataRestored, syncStatus }) => {
  const [showBackup, setShowBackup] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [timeSheet, setTimeSheet] = useState<{ dose: Habit; siblings: number } | null>(null);
  const [itemSheet, setItemSheet] = useState<Habit[] | null>(null);
  const [catSheet, setCatSheet] = useState<{ name: string; count: number } | null>(null);
  // Category sections fold like an accordion. One category: open. Several: closed until opened.
  // The choice is remembered on this device.
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('lc_settings_sections') || '{}'); } catch { return {}; }
  });
  const catCount = new Set(habits.map(h => h.category)).size;
  const isOpen = (cat: string) => openSections[cat] ?? catCount <= 1;
  const toggleSection = (cat: string) => setOpenSections(prev => {
    const next = { ...prev, [cat]: !isOpen(cat) };
    try { localStorage.setItem('lc_settings_sections', JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  const [showCatManager, setShowCatManager] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  // The server decides who is an admin; this only hides the row for everyone else.
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  useEffect(() => {
    let live = true;
    checkIsAdmin().then(ok => {
      if (!live) return;
      setIsAdmin(ok);
      if (ok && window.location.pathname === '/admin') setShowAdmin(true);
    });
    return () => { live = false; };
  }, [user.id]);
  const permission = getNotificationPermission();
  const permissionNote =
    permission === 'unsupported' ? 'This browser has no system notifications; reminders show inside the app. On iPhone, add the app to your Home Screen.'
    : permission === 'denied' ? 'Notifications are blocked in browser settings; reminders show inside the app.'
    : 'Reminders fire at each habit\'s time while the app is open or in the background.';

  const sync = {
    idle: { icon: Cloud, text: 'Synced to your account', cls: 'text-slate-400' },
    saved: { icon: Cloud, text: 'All changes saved to your account', cls: 'text-emerald-600 dark:text-emerald-400' },
    syncing: { icon: RefreshCw, text: 'Saving…', cls: 'text-primary dark:text-primary-400' },
    offline: { icon: CloudOff, text: 'Offline · changes will sync when you reconnect', cls: 'text-amber-600 dark:text-amber-400' },
    error: { icon: CloudOff, text: "Couldn't sync · will retry on your next change", cls: 'text-red-600 dark:text-red-400' },
  }[syncStatus];
  const SyncIcon = sync.icon;

  const Toggle = ({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) => (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-slate-200 dark:bg-white/10'}`}>
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  );

  return (
    <div className="space-y-6 pb-24">
      <div className="px-1 pt-6">
        <h1 className="page-title">Settings</h1>
      </div>

      {/* Profile */}
      <div className="surface flex items-center gap-4 p-4">
        <button onClick={() => setShowProfile(true)} aria-label="Edit profile photo" className="relative transition active:scale-95">
          <Avatar user={user} />
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-primary shadow ring-1 ring-slate-200 dark:bg-card dark:text-primary-400 dark:ring-white/10"><Pencil size={11} /></span>
        </button>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">{user.name}</h3>
          <p className="truncate text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
          <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${sync.cls}`}>
            <SyncIcon size={12} className={syncStatus === 'syncing' ? 'animate-spin' : ''} /> {sync.text}
          </p>
        </div>
        <button onClick={() => setShowProfile(true)} className="shrink-0 rounded-full bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-100 dark:bg-primary/15 dark:text-primary-400">Edit</button>
        {user.authType === 'google' && (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:bg-white/[0.06] dark:text-slate-400"><ShieldCheck size={11} /> Google</span>
        )}
      </div>

      {/* Habits */}
      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="section-title">Habits</h2>
          <span className="text-xs text-slate-400">{habits.length} total</span>
        </div>
        <div className="surface overflow-hidden">
          <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
            {[
              { label: 'New habit', icon: Plus, onClick: () => onOpenEditor() },
              { label: 'Categories', icon: Layers, onClick: () => setShowCatManager(true) },
              { label: 'Import file', icon: Upload, onClick: () => setShowImport(true) },
            ].map(({ label, icon: Icon, onClick }) => (
              <button key={label} onClick={onClick} className="flex flex-col items-center gap-1.5 py-3.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/[0.03]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400"><Icon size={16} /></span>
                {label}
              </button>
            ))}
          </div>
          {habits.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-8 text-center">
              <ListChecks size={22} className="mb-2 text-slate-300" />
              <p className="text-sm text-slate-400">No habits yet. Add one or import a CSV/Excel file.</p>
            </div>
          ) : (
            <div>
              {[...new Set<string>(habits.map(h => h.category))].map(cat => {
                const list = habits.filter(h => h.category === cat).sort((x, y) => x.time.localeCompare(y.time));
                return (
                  <div key={cat}>
                    <div className="sticky top-0 z-[1] flex items-center gap-2 border-b border-slate-100 bg-slate-50/95 py-1.5 pl-2 pr-4 backdrop-blur dark:border-white/[0.06] dark:bg-card/95">
                      <button onClick={() => toggleSection(cat)} aria-expanded={isOpen(cat)} aria-label={`${isOpen(cat) ? 'Collapse' : 'Expand'} ${cat}`}
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-slate-100 dark:hover:bg-white/[0.04]">
                        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform duration-300 ${isOpen(cat) ? '' : '-rotate-90'}`} />
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white dark:bg-white/[0.06] [&>svg]:h-3.5 [&>svg]:w-3.5">{getHabitIcon('', cat)}</span>
                        <p className="truncate text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">{cat} <span className="font-medium normal-case tracking-normal text-slate-400">· {groupByName(list).length}{groupByName(list).length !== list.length ? ` · ${list.length}×` : ""}</span></p>
                      </button>
                      <button onClick={() => setCatSheet({ name: cat, count: list.length })} aria-label={`Edit category ${cat}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-primary dark:hover:bg-white/[0.06]"><Pencil size={13} /></button>
                      <button onClick={() => onOpenEditor({ category: cat, frequency: [0, 1, 2, 3, 4, 5, 6] })} aria-label={`Add to ${cat}`} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary-100 dark:bg-primary/15 dark:text-primary-400">
                        <Plus size={12} strokeWidth={2.5} /> Add
                      </button>
                    </div>
                    <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen(cat) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div className="overflow-hidden" inert={!isOpen(cat) || undefined}>
                    <p className="px-4 pt-2.5 text-[11px] text-slate-400">Tap a time to change or delete it · ✎ to edit the name or the whole item</p>
                    <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {groupByName(list).map(({ name, doses }) => {
                        const first = doses[0];
                        const notes = [...new Set(doses.map(d => shortNote(d.description)).filter(Boolean))];
                        return (
                          <li key={name} className="row-in px-4 py-3">
                            <div className="flex items-start gap-3">
                              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06]">{getHabitIcon(first.title, first.category)}</div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <button onClick={() => setItemSheet(doses)} className="min-w-0 truncate text-left text-sm font-semibold text-slate-900 hover:text-primary dark:text-slate-100">{first.title}</button>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{timesLabel(doses.length)}</span>
                                    <button onClick={() => setItemSheet(doses)} aria-label={`Edit ${first.title}`} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-primary dark:hover:bg-white/[0.06]"><Pencil size={13} /></button>
                                  </div>
                                </div>
                                <p className="truncate text-xs text-slate-400">{[notes.join(' / '), formatFrequency(first.frequency)].filter(Boolean).join(' · ')}</p>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {doses.map(d => {
                                    const { Icon, cls } = doseTone(d.time);
                                    return (
                                      <button key={d.id} onClick={() => setTimeSheet({ dose: d, siblings: doses.length })} aria-label={`Edit ${d.title} at ${d.time}`}
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ring-1 transition hover:-translate-y-px active:scale-95 ${cls} ${d.enabled === false ? 'opacity-50 line-through' : ''}`}>
                                        <Icon size={12} strokeWidth={2.5} /> {d.time} <Pencil size={10} strokeWidth={2.5} className="ml-0.5 opacity-60" />
                                      </button>
                                    );
                                  })}
                                  <button onClick={() => onOpenEditor({ title: first.title, category: first.category, description: first.description, frequency: first.frequency })} aria-label={`Add another time for ${first.title}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-500 transition hover:border-primary hover:text-primary active:scale-95 dark:border-white/20 dark:text-slate-400">
                                    <Plus size={12} strokeWidth={2.5} /> Time
                                  </button>
                                </div>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Preferences */}
      <section>
        <h2 className="section-title mb-2 px-1">Preferences</h2>
        <div className="surface divide-y divide-slate-100 dark:divide-white/[0.06]">
          <div className="flex items-start gap-3 p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400"><Bell size={18} /></div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Reminders</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{permissionNote}</p>
              {notificationsOn && (
                <button onClick={onTestReminder} className="mt-2 text-xs font-semibold text-primary hover:underline dark:text-primary-400">Send a test reminder</button>
              )}
            </div>
            <Toggle checked={notificationsOn} onChange={onToggleNotifications} label="Reminders" />
          </div>
          {notificationsOn && <PushSetting />}
          {notificationsOn && <DigestSetting onChanged={onDigestChanged} />}
          <div className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">{themeMode === 'auto' ? <SunMoon size={18} /> : darkMode ? <Moon size={18} /> : <Sun size={18} />}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Theme</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{themeMode === 'auto' ? `Light by day, dark at night · ${darkMode ? 'dark' : 'light'} now` : themeMode === 'dark' ? 'Always dark' : 'Always light'}</p>
              </div>
            </div>
            <div role="radiogroup" aria-label="Theme" className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/[0.06]">
              {([['auto', 'Auto', SunMoon], ['light', 'Light', Sun], ['dark', 'Dark', Moon]] as const).map(([mode, label, Icon]) => (
                <button key={mode} role="radio" aria-checked={themeMode === mode} onClick={() => onChangeTheme(mode)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${themeMode === mode ? 'bg-white text-primary shadow-sm dark:bg-card dark:text-primary-400' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}>
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section>
        <h2 className="section-title mb-2 px-1">Calendar</h2>
        <button onClick={() => setShowCalendar(true)} className="surface flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.03]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-emerald-500 text-white"><CalendarDays size={18} /></div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Calendar sync</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">See habits and to-dos in Google Calendar or iPhone Calendar</p>
          </div>
          <ChevronRight size={18} className="text-slate-400" />
        </button>
      </section>

      {isAdmin && (
        <section>
          <h2 className="section-title mb-2 px-1">Admin</h2>
          <button onClick={() => setShowAdmin(true)} className="surface flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.03]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-secondary text-white"><Shield size={18} /></div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Manage users</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">See who signed up, suspend or delete accounts</p>
            </div>
            <ChevronRight size={18} className="text-slate-400" />
          </button>
        </section>
      )}

      {/* Account */}
      <section>
        <h2 className="section-title mb-2 px-1">Account</h2>
        <div className="surface divide-y divide-slate-100 overflow-hidden dark:divide-white/[0.06]">
          <button onClick={onLogout} className="flex w-full items-center gap-3 p-4 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/[0.03]">
            <LogOut size={18} className="text-slate-400" /> Log out
          </button>
          <button onClick={() => setShowBackup(true)} className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.03]">
            <DatabaseBackup size={18} className="text-sky-500" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Back up & restore</span><span className="block text-xs text-slate-400">Download all your data as a file, or bring a backup back</span></span>
            <ChevronRight size={18} className="text-slate-400" />
          </button>
          <button onClick={() => setShowDelete(true)} className="flex w-full items-center gap-3 p-4 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/5">
            <UserX size={18} /> Delete account
          </button>
        </div>
      </section>

      {timeSheet && <TimeSheet dose={timeSheet.dose} siblings={timeSheet.siblings} onClose={() => setTimeSheet(null)} onChanged={onCategoriesChanged} onFullEdit={h => onOpenEditor(h)} />}
      {catSheet && <CategorySheet name={catSheet.name} count={catSheet.count} onClose={() => setCatSheet(null)} onChanged={onCategoriesChanged} />}
      {itemSheet && <ItemSheet doses={itemSheet} onClose={() => setItemSheet(null)} onChanged={onCategoriesChanged} />}
      {showCatManager && <CategoryManager onClose={() => { setShowCatManager(false); onCategoriesChanged(); }} />}
      {showProfile && <ProfileSheet user={user} onClose={() => setShowProfile(false)} onChanged={onProfileChanged} />}
      {showAdmin && <Suspense fallback={null}><AdminScreen currentUserId={user.id} onClose={() => { setShowAdmin(false); if (window.location.pathname === '/admin') window.history.replaceState(null, '', '/'); }} /></Suspense>}
      {showCalendar && <Suspense fallback={null}><CalendarSheet onClose={() => setShowCalendar(false)} /></Suspense>}
      {showBackup && <BackupSheet user={user} onClose={() => setShowBackup(false)} onRestored={onDataRestored} />}
      {showDelete && <DeleteAccountSheet user={user} onClose={() => setShowDelete(false)} onConfirm={onDeleteAccount} />}
      {showImport && <ImportDialog onClose={() => setShowImport(false)} onImported={onCategoriesChanged} />}
    </div>
  );
};

export default SettingsScreen;
