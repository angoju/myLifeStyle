
import React, { useState } from 'react';
import { getNotificationPermission } from '../services/reminderService';
import PushSetting from './PushSetting';
import { User, Habit } from '../types';
import { Bell, Moon, LogOut, ChevronRight, Plus, UserX, Layers, Upload, ListChecks, Cloud, CloudOff, RefreshCw, ShieldCheck } from 'lucide-react';
import ImportDialog from './ImportDialog';
import type { SyncStatus } from '../services/syncService';
import { formatFrequency } from '../constants';
import CategoryManager from './CategoryManager';

interface SettingsScreenProps {
  user: User;
  habits: Habit[];
  darkMode: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onOpenEditor: (habit?: Partial<Habit>) => void;
  notificationsOn: boolean;
  onToggleNotifications: () => void;
  onTestReminder: () => void;
  onCategoriesChanged: () => void;
  onDeleteAccount: () => void;
  syncStatus: SyncStatus;
}

const SettingsScreen: React.FC<SettingsScreenProps> = ({ user, habits, darkMode, onToggleTheme, onLogout, onOpenEditor, notificationsOn, onToggleNotifications, onTestReminder, onCategoriesChanged, onDeleteAccount, syncStatus }) => {
  const [showCatManager, setShowCatManager] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const permission = getNotificationPermission();
  const permissionNote =
    permission === 'unsupported' ? 'This browser has no system notifications; reminders show inside the app. On iPhone, add the app to your Home Screen.'
    : permission === 'denied' ? 'Notifications are blocked in browser settings; reminders show inside the app.'
    : 'Reminders fire at each habit\'s time while the app is open or in the background.';

  const handleDeleteAccount = onDeleteAccount;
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
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-secondary text-xl font-bold text-white shadow-lift">
          {user.name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">{user.name}</h3>
          <p className="truncate text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
          <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${sync.cls}`}>
            <SyncIcon size={12} className={syncStatus === 'syncing' ? 'animate-spin' : ''} /> {sync.text}
          </p>
        </div>
        {user.authType === 'google' && (
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:bg-white/[0.06] dark:text-slate-400"><ShieldCheck size={11} /> Google</span>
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
            <div className="max-h-[28rem] overflow-y-auto">
              {[...new Set<string>(habits.map(h => h.category))].map(cat => {
                const list = habits.filter(h => h.category === cat).sort((x, y) => x.time.localeCompare(y.time));
                return (
                  <div key={cat}>
                    <div className="sticky top-0 z-[1] flex items-center justify-between border-b border-slate-100 bg-slate-50/95 px-4 py-2 backdrop-blur dark:border-white/[0.06] dark:bg-card/95">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{cat} <span className="font-medium normal-case tracking-normal text-slate-400">· {list.length}</span></p>
                      <button onClick={() => onOpenEditor({ category: cat, frequency: [0, 1, 2, 3, 4, 5, 6] })} aria-label={`Add to ${cat}`} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary-100 dark:bg-primary/15 dark:text-primary-400">
                        <Plus size={12} strokeWidth={2.5} /> Add
                      </button>
                    </div>
                    <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {list.map(h => (
                        <li key={h.id}>
                          <button onClick={() => onOpenEditor(h)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                            <span className="w-12 shrink-0 rounded-md bg-slate-100 py-1 text-center text-[11px] font-bold tabular-nums text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">{h.time}</span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{h.title}</p>
                              <p className="truncate text-xs text-slate-400">{h.description ? `${h.description} · ` : ''}{formatFrequency(h.frequency)}</p>
                            </div>
                            <ChevronRight size={16} className="text-slate-300 dark:text-slate-600" />
                          </button>
                        </li>
                      ))}
                    </ul>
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
          <div className="flex items-center gap-3 p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"><Moon size={18} /></div>
            <p className="flex-1 text-sm font-semibold text-slate-900 dark:text-white">Dark mode</p>
            <Toggle checked={darkMode} onChange={onToggleTheme} label="Dark mode" />
          </div>
        </div>
      </section>

      {/* Account */}
      <section>
        <h2 className="section-title mb-2 px-1">Account</h2>
        <div className="surface divide-y divide-slate-100 overflow-hidden dark:divide-white/[0.06]">
          <button onClick={onLogout} className="flex w-full items-center gap-3 p-4 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/[0.03]">
            <LogOut size={18} className="text-slate-400" /> Log out
          </button>
          <button onClick={handleDeleteAccount} className="flex w-full items-center gap-3 p-4 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/5">
            <UserX size={18} /> Delete account
          </button>
        </div>
      </section>

      {showCatManager && <CategoryManager onClose={() => { setShowCatManager(false); onCategoriesChanged(); }} />}
      {showImport && <ImportDialog onClose={() => setShowImport(false)} onImported={onCategoriesChanged} />}
    </div>
  );
};

export default SettingsScreen;
