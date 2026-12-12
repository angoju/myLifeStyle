import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, RefreshCw, Search, Users, Activity, UserPlus, MailWarning, ShieldCheck, Ban, Trash2, ChevronDown, Smartphone, ListChecks, History, Loader2, AlertCircle, RotateCcw } from 'lucide-react';
import { AdminUser, AdminAction, ClientError, recentErrors, listUsers, recentActions, deleteUser, setSuspended, isSuspended } from '../services/adminService';

interface AdminScreenProps {
  currentUserId: string;
  onClose: () => void;
}

type Filter = 'all' | 'active' | 'unverified' | 'suspended';

const DAY = 86400000;
const ts = (s?: string | null) => (s ? Date.parse(s) : 0);
const lastActive = (u: AdminUser) => Math.max(ts(u.last_sign_in_at), ts(u.synced_at));

const ago = (t: number) => {
  if (!t) return 'never';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
const fullDate = (s?: string | null) => (s ? new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';
const TINTS = ['from-indigo-500 to-violet-500', 'from-emerald-500 to-teal-500', 'from-amber-500 to-orange-500', 'from-rose-500 to-pink-500', 'from-sky-500 to-cyan-500'];
const tint = (id: string) => TINTS[id.charCodeAt(0) % TINTS.length];

const ACTION_LABEL: Record<AdminAction['action'], { text: string; cls: string }> = {
  delete: { text: 'Deleted', cls: 'text-red-600 dark:text-red-400' },
  suspend: { text: 'Suspended', cls: 'text-amber-600 dark:text-amber-400' },
  restore: { text: 'Restored', cls: 'text-emerald-600 dark:text-emerald-400' },
};

const Badge: React.FC<{ cls: string; children: React.ReactNode }> = ({ cls, children }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}>{children}</span>
);

const AdminScreen: React.FC<AdminScreenProps> = ({ currentUserId, onClose }) => {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [actions, setActions] = useState<AdminAction[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  // Only the newest load may update the list, so a slow refresh can't overwrite fresher data.
  const loadSeq = useRef(0);
  const [errors, setErrors] = useState<ClientError[]>([]);
  const [openErr, setOpenErr] = useState<number | null>(null);
  const load = async () => {
    const seq = ++loadSeq.current;
    setLoading(true); setError('');
    try {
      const [u, a, er] = await Promise.all([listUsers(), recentActions(), recentErrors()]);
      if (seq !== loadSeq.current) return;
      setUsers(u); setActions(a); setErrors(er);
    } catch (e: any) {
      if (seq === loadSeq.current) setError(e?.message || 'Could not load users.');
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);
  // Behave like a modal: focus moves in, the app behind can't be reached, Escape closes.
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const root = document.getElementById('root');
    const prevFocus = document.activeElement as HTMLElement | null;
    root?.setAttribute('inert', '');
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      root?.removeAttribute('inert');
      prevFocus?.focus?.();
    };
  }, []);

  const now = Date.now();
  const stats = useMemo(() => {
    const list = users ?? [];
    return {
      total: list.length,
      active: list.filter(u => now - lastActive(u) < 7 * DAY).length,
      fresh: list.filter(u => now - ts(u.created_at) < 7 * DAY).length,
      unverified: list.filter(u => !u.email_confirmed_at).length,
    };
  }, [users]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users ?? [])
      .filter(u => !q || u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q))
      .filter(u => filter === 'all' ? true
        : filter === 'active' ? now - lastActive(u) < 7 * DAY
        : filter === 'unverified' ? !u.email_confirmed_at
        : isSuspended(u))
      .sort((a, b) => lastActive(b) - lastActive(a));
  }, [users, query, filter]);

  const run = async (u: AdminUser, kind: 'delete' | 'suspend' | 'restore') => {
    if (busyId) return;
    setBusyId(u.id); setError(''); setNotice('');
    try {
      if (kind === 'delete') await deleteUser(u.id);
      else await setSuspended(u.id, kind === 'suspend');
      setNotice(kind === 'delete' ? `Deleted ${u.email}.` : kind === 'suspend' ? `Suspended ${u.email}. They can't sign in again, and any open app stops working within an hour.` : `Restored ${u.email}.`);
      setConfirmId(null);
      if (kind === 'delete') setOpenId(null);
      await load();
    } catch (e: any) {
      setError(e?.message || 'That did not work.');
    } finally {
      setBusyId(null);
    }
  };

  const tiles = [
    { label: 'Users', value: stats.total, Icon: Users, cls: 'bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400' },
    { label: 'Active · 7 days', value: stats.active, Icon: Activity, cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' },
    { label: 'New · 7 days', value: stats.fresh, Icon: UserPlus, cls: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400' },
    { label: 'Email not verified', value: stats.unverified, Icon: MailWarning, cls: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400' },
  ];
  const filters: [Filter, string][] = [['all', 'All'], ['active', 'Active'], ['unverified', 'Unverified'], ['suspended', 'Suspended']];

  // Portal to <body> so the page covers the whole screen even inside an animated (transformed) tab.
  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-slate-50 animate-in fade-in dark:bg-dark" role="dialog" aria-modal="true" aria-label="Admin" ref={dialogRef} tabIndex={-1}>
      <div className="sticky top-0 z-10 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl dark:border-white/[0.06] dark:bg-card/85">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)]">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-secondary text-white"><ShieldCheck size={18} /></div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Admin</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">All Daily Coach accounts</p>
          </div>
          <button onClick={load} aria-label="Refresh" className="icon-btn" disabled={loading || busyId !== null}><RefreshCw size={18} className={loading ? 'animate-spin' : ''} /></button>
          <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20} /></button>
        </div>
      </div>

      <div className="mx-auto max-w-2xl space-y-5 px-4 pb-16 pt-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map(({ label, value, Icon, cls }) => (
            <div key={label} className="surface p-3.5">
              <div className={`mb-2 flex h-8 w-8 items-center justify-center rounded-lg ${cls}`}><Icon size={16} /></div>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{users ? value : '–'}</p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
            </div>
          ))}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> <span>{error}</span>
          </div>
        )}
        {notice && !error && (
          <div className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{notice}</div>
        )}

        <div className="space-y-3">
          <label className="surface flex items-center gap-2 px-3.5 py-2.5">
            <Search size={16} className="text-slate-400" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or email" aria-label="Search users"
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white" />
          </label>
          <div className="flex gap-1.5 overflow-x-auto">
            {filters.map(([id, label]) => (
              <button key={id} onClick={() => setFilter(id)} aria-pressed={filter === id}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${filter === id ? 'bg-primary text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-card dark:text-slate-300 dark:ring-white/10'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {!users && loading && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-primary" size={24} /></div>}

        {users && (
          <div className="surface divide-y divide-slate-100 overflow-hidden dark:divide-white/[0.06]">
            {shown.length === 0 && <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">No users match.</p>}
            {shown.map(u => {
              const open = openId === u.id;
              const me = u.id === currentUserId;
              const suspended = isSuspended(u);
              const busy = busyId === u.id;
              const locked = busyId !== null || loading; // one change at a time, and not mid-refresh
              return (
                <div key={u.id}>
                  <button onClick={() => { setOpenId(open ? null : u.id); setConfirmId(null); }} aria-expanded={open}
                    className="flex w-full items-center gap-3 p-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white ${tint(u.id)} ${suspended ? 'opacity-40 grayscale' : ''}`}>{initials(u.name)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">{u.name}</span>
                        {me && <Badge cls="bg-slate-100 text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">You</Badge>}
                        {u.is_admin && <Badge cls="bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400"><ShieldCheck size={10} /> Admin</Badge>}
                        {!u.email_confirmed_at && <Badge cls="bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">Unverified</Badge>}
                        {suspended && <Badge cls="bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400"><Ban size={10} /> Suspended</Badge>}
                      </div>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{lastActive(u) ? `Active ${ago(lastActive(u))}` : 'Never signed in'} · {u.habits} habit{u.habits === 1 ? '' : 's'}</p>
                    </div>
                    <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>

                  {open && (
                    <div className="space-y-3 bg-slate-50/70 px-3.5 pb-4 pt-1 dark:bg-white/[0.02]">
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                        {([
                          ['Joined', fullDate(u.created_at)],
                          ['Last sign-in', fullDate(u.last_sign_in_at)],
                          ['Last synced', fullDate(u.synced_at)],
                          ['Last habit logged', u.last_log_date || '—'],
                          ['Email verified', u.email_confirmed_at ? fullDate(u.email_confirmed_at) : 'Not yet'],
                          ['Signs in with', u.provider === 'google' ? 'Google' : 'Email and password'],
                        ] as const).map(([k, v]) => (
                          <div key={k}><dt className="text-slate-400">{k}</dt><dd className="font-medium text-slate-700 dark:text-slate-200">{v}</dd></div>
                        ))}
                      </dl>
                      <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 ring-1 ring-slate-200 dark:bg-card dark:ring-white/10"><ListChecks size={12} /> {u.habits} habits</span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 ring-1 ring-slate-200 dark:bg-card dark:ring-white/10"><History size={12} /> {u.logs} logs</span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 ring-1 ring-slate-200 dark:bg-card dark:ring-white/10"><Smartphone size={12} /> {u.devices} phone{u.devices === 1 ? '' : 's'} with reminders</span>
                      </div>

                      {u.is_admin ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">Admin accounts can't be suspended or deleted from here.</p>
                      ) : confirmId === u.id ? (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-500/20 dark:bg-red-500/10">
                          <p className="text-sm font-semibold text-red-700 dark:text-red-300">Delete {u.email}?</p>
                          <p className="mt-0.5 text-xs text-red-600/90 dark:text-red-300/80">Their account, {u.habits} habits and {u.logs} logs are removed for good. This can't be undone.</p>
                          <div className="mt-3 flex gap-2">
                            <button onClick={() => setConfirmId(null)} disabled={busy} className="flex-1 rounded-xl bg-white py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-card dark:text-slate-200 dark:ring-white/10">Cancel</button>
                            <button onClick={() => run(u, 'delete')} disabled={locked} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
                              {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete forever
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <button onClick={() => run(u, suspended ? 'restore' : 'suspend')} disabled={locked}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60 dark:bg-card dark:text-slate-200 dark:ring-white/10">
                            {busy ? <Loader2 size={14} className="animate-spin" /> : suspended ? <RotateCcw size={14} /> : <Ban size={14} />} {suspended ? 'Restore access' : 'Suspend'}
                          </button>
                          <button onClick={() => setConfirmId(u.id)} disabled={locked}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50 disabled:opacity-60 dark:bg-card dark:text-red-400 dark:ring-red-500/30">
                            <Trash2 size={14} /> Delete user
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {users && (
          <section>
            <h2 className="section-title mb-2 px-1">Recent admin actions</h2>
            <div className="surface divide-y divide-slate-100 dark:divide-white/[0.06]">
              {actions.length === 0 && <p className="p-4 text-sm text-slate-500 dark:text-slate-400">Nothing yet.</p>}
              {actions.map((a, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className={`w-20 shrink-0 font-semibold ${ACTION_LABEL[a.action]?.cls ?? ''}`}>{ACTION_LABEL[a.action]?.text ?? a.action}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">{a.target_email}</span>
                  <span className="shrink-0 text-xs text-slate-400">{ago(ts(a.at))}</span>
                </div>
              ))}
            </div>
          </section>
        )}
        {users && (
          <section>
            <h2 className="section-title mb-2 px-1">App errors (last 100)</h2>
            <div className="surface divide-y divide-slate-100 dark:divide-white/[0.06]">
              {errors.length === 0 && <p className="p-4 text-sm text-slate-500 dark:text-slate-400">No errors reported. (Needs supabase/monitoring.sql.)</p>}
              {errors.map((e, i) => (
                <button key={i} onClick={() => setOpenErr(openErr === i ? null : i)} className="block w-full px-4 py-2.5 text-left text-sm">
                  <div className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate font-medium text-red-600 dark:text-red-400">{e.message}</span>
                    <span className="shrink-0 text-xs text-slate-400">{ago(ts(e.at))}</span>
                  </div>
                  <p className="truncate text-xs text-slate-400">{[e.email, e.version, e.url].filter(Boolean).join(' · ')}</p>
                  {openErr === i && <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-[10px] text-slate-600 dark:bg-white/[0.04] dark:text-slate-300">{[e.stack, e.agent].filter(Boolean).join('\n\n')}</pre>}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default AdminScreen;
