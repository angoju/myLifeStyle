import React, { useState } from 'react';
import { X, Users, Copy, Share2, RefreshCw, Crown, Check, Pencil, LogOut, Trash2 } from 'lucide-react';
import { SharedList, inviteLink, resetInvite } from '../services/sharedService';

// Invite people to a shared list, see who is in it, rename, leave or delete it.
const ShareListSheet: React.FC<{ list: SharedList; myId: string; onClose: () => void; onChanged: () => void; onLeave: () => void; onRename: () => void }> =
  ({ list, myId, onClose, onChanged, onLeave, onRename }) => {
    const [copied, setCopied] = useState(false);
    const owner = list.owner_id === myId;
    const link = inviteLink(list.invite_code);
    const text = `Join my "${list.name}" list on Daily Coach: ${link} (code ${list.invite_code})`;
    const copy = async () => {
      try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
      catch { window.prompt('Copy this invite:', text); }
    };
    const share = async () => {
      if (navigator.share) { try { await navigator.share({ title: list.name, text }); } catch { /* cancelled */ } }
      else copy();
    };
    const newCode = async () => {
      if (!confirm('Make a new invite code? The old link and code stop working.')) return;
      try { await resetInvite(list.id); onChanged(); } catch (e: any) { alert(e?.message); }
    };
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4" onClick={onClose}>
        <div onClick={e => e.stopPropagation()} className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-in slide-in-from-bottom-10 dark:bg-card sm:rounded-3xl">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white"><Users size={18} /></div>
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">{list.name}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Shared list · {list.members.length} member{list.members.length === 1 ? '' : 's'}</p>
              </div>
            </div>
            <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20} /></button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <div className="rounded-2xl bg-slate-50 p-4 text-center dark:bg-white/[0.04]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Invite code</p>
              <p className="mt-1 select-all font-mono text-3xl font-bold tracking-[0.25em] text-slate-900 dark:text-white">{list.invite_code}</p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Send the link. Whoever opens it, and signs in, joins this list and can add and tick off tasks.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button onClick={share} className="btn-primary !py-2.5"><Share2 size={16} /> Share link</button>
                <button onClick={copy} className="btn-ghost !py-2.5">{copied ? <><Check size={16} /> Copied</> : <><Copy size={16} /> Copy</>}</button>
              </div>
            </div>

            <div>
              <p className="field-label">Members</p>
              <ul className="space-y-1.5">
                {list.members.map(m => (
                  <li key={m.user_id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary dark:bg-primary/15 dark:text-primary-400">{(m.display_name || '?').slice(0, 1).toUpperCase()}</span>
                    <span className="flex-1 truncate text-sm font-medium text-slate-800 dark:text-slate-100">{m.display_name || 'Member'}{m.user_id === myId ? ' (you)' : ''}</span>
                    {m.user_id === list.owner_id && <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-500"><Crown size={12} /> Owner</span>}
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid gap-2">
              {owner && <button onClick={onRename} className="btn-ghost justify-start !py-2.5"><Pencil size={16} /> Rename for everyone</button>}
              {owner && <button onClick={newCode} className="btn-ghost justify-start !py-2.5"><RefreshCw size={16} /> New invite code</button>}
              <button onClick={onLeave} className="inline-flex items-center gap-2 rounded-xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400">
                {owner ? <><Trash2 size={16} /> Delete list for everyone</> : <><LogOut size={16} /> Leave list</>}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

export default ShareListSheet;
