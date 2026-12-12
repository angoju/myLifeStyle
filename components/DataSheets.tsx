import React, { useRef, useState } from 'react';
import { X, Download, Upload, UserX, Loader2, Check, AlertTriangle, DatabaseBackup } from 'lucide-react';
import { User } from '../types';
import { downloadBackup, parseBackup, summarize, restoreBackup, BackupFile } from '../services/backupService';

// Settings → Back up & restore, and the Delete account confirmation.

const Sheet: React.FC<{ title: string; sub: string; icon: React.ReactNode; tint: string; onClose: () => void; children: React.ReactNode }> = ({ title, sub, icon, tint, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4" onClick={onClose}>
    <div onClick={e => e.stopPropagation()} className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-in slide-in-from-bottom-10 dark:bg-card sm:rounded-3xl">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
        <div className="flex min-w-0 items-center gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${tint}`}>{icon}</div>
          <div className="min-w-0"><h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">{title}</h2><p className="text-xs text-slate-500 dark:text-slate-400">{sub}</p></div>
        </div>
        <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20} /></button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 pb-[max(env(safe-area-inset-bottom),20px)]">{children}</div>
    </div>
  </div>
);

export const BackupSheet: React.FC<{ user: User; onClose: () => void; onRestored: () => void }> = ({ user, onClose, onRestored }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<BackupFile | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const pick = async (f?: File) => {
    setError(''); setDone(''); setFile(null);
    if (!f) return;
    try { setFile(parseBackup(await f.text())); } catch (e: any) { setError(e?.message || 'Could not read that file.'); }
  };
  const restore = async (mode: 'merge' | 'replace') => {
    if (!file) return;
    if (mode === 'replace' && !confirm('Replace everything in your account with this backup? Habits, history and to-dos not in the file will be removed.')) return;
    setBusy(true);
    try { await restoreBackup(user.id, file, mode); setDone(mode === 'merge' ? 'Backup added to your account.' : 'Your account now matches the backup.'); setFile(null); onRestored(); }
    catch (e: any) { setError(e?.message || 'Could not restore.'); }
    finally { setBusy(false); }
  };
  const s = file ? summarize(file) : null;

  return (
    <Sheet title="Back up & restore" sub="A copy of all your data as one file" icon={<DatabaseBackup size={18} />} tint="bg-gradient-to-br from-sky-500 to-indigo-500" onClose={onClose}>
      <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/[0.04]">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Download a backup</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Habits, full history, categories, settings, to-dos, water, steps and mood. Photos stay in your account and are not in the file.</p>
        <button onClick={() => downloadBackup(user)} className="btn-primary mt-3 w-full"><Download size={16} /> Download backup (.json)</button>
      </div>

      <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/[0.04]">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Restore from a backup</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Pick a Daily Coach backup file. You choose how to restore it next.</p>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        <button onClick={() => fileRef.current?.click()} className="btn-ghost mt-3 w-full"><Upload size={16} /> Choose backup file</button>
        {file && s && (
          <div className="mt-3 rounded-xl bg-white p-3 ring-1 ring-slate-200 dark:bg-card dark:ring-white/10">
            <p className="text-xs text-slate-500 dark:text-slate-400">From {new Date(file.exportedAt).toLocaleString()}{file.account?.email ? ` · ${file.account.email}` : ''}</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{s.habits} habits · {s.logs.toLocaleString()} history entries · {s.todos} to-dos</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button disabled={busy} onClick={() => restore('merge')} className="btn-primary !px-3 !py-2.5">{busy ? <Loader2 size={16} className="animate-spin" /> : 'Merge'}</button>
              <button disabled={busy} onClick={() => restore('replace')} className="btn-ghost !px-3 !py-2.5 !text-red-600 dark:!text-red-400">Replace all</button>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Merge keeps everything you have and adds what's in the file. Replace makes your account exactly the backup.</p>
          </div>
        )}
        {error && <p className="mt-3 flex items-start gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"><AlertTriangle size={14} className="shrink-0" /> {error}</p>}
        {done && <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400"><Check size={14} /> {done}</p>}
      </div>
    </Sheet>
  );
};

export const DeleteAccountSheet: React.FC<{ user: User; onClose: () => void; onConfirm: () => Promise<void> }> = ({ user, onClose, onConfirm }) => {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const ok = typed.trim().toUpperCase() === 'DELETE';
  return (
    <Sheet title="Delete account" sub={user.email} icon={<UserX size={18} />} tint="bg-gradient-to-br from-rose-500 to-red-600" onClose={busy ? () => {} : onClose}>
      <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-300">
        <p className="font-semibold">This can't be undone.</p>
        <p className="mt-1 text-xs leading-relaxed">Your account, habits, full history, to-dos, photos, phone notifications and the lists you own for your family are deleted for good. You'll be signed out on every device.</p>
      </div>
      <button onClick={async () => { await downloadBackup(user); setSaved(true); }} className="btn-ghost w-full">
        {saved ? <><Check size={16} /> Backup saved</> : <><Download size={16} /> Download a backup first</>}
      </button>
      <label className="block">
        <span className="field-label">Type DELETE to confirm</span>
        <input value={typed} onChange={e => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" className="field" placeholder="DELETE" />
      </label>
      <button disabled={!ok || busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-red-700 active:scale-[0.98] disabled:opacity-40">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <UserX size={16} />} Delete my account forever
      </button>
    </Sheet>
  );
};
