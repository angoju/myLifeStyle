import React, { useEffect, useState } from 'react';
import { X, CalendarDays, Copy, Check, RefreshCw, Loader2, AlertTriangle, Power } from 'lucide-react';
import { supabase } from '../services/supabaseClient';

// Settings → Calendar sync: a private subscription link so habits and to-dos show in
// Google Calendar or the iPhone Calendar app. Calendars refresh it on their own schedule
// (Google: every few hours; iPhone: you can pick how often).

const friendly = (msg = '') =>
  /my_calendar_feed|function|schema cache|does not exist/i.test(msg) ? 'Calendar sync is not set up yet: run supabase/calendar.sql in Supabase.'
  : /fetch|network/i.test(msg) ? 'No internet. Try again when you are online.'
  : msg || 'Something went wrong.';

const CalendarSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [off, setOff] = useState(false);

  const load = async (reset = false) => {
    if (!supabase) { setError('Calendar sync needs the cloud account.'); setBusy(false); return; }
    setBusy(true); setError('');
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const { data, error } = await supabase.rpc('my_calendar_feed', { p_tz: tz, p_reset: reset });
    if (error) setError(friendly(error.message)); else if (typeof data === 'string' && data) { setToken(data); setOff(false); } else setError('Could not make the link. Please try again.');
    setBusy(false);
  };
  useEffect(() => { load(); }, []);

  const host = window.location.host;
  const https = token ? `${window.location.origin}/api/cal/${token}.ics` : '';
  const webcal = token ? `webcal://${host}/api/cal/${token}.ics` : '';
  const google = token ? `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}` : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(https); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
    catch { window.prompt('Copy this link:', https); }
  };
  const reset = () => { if (confirm('Make a new link? Calendars using the old link stop updating, and you add the new one again.')) load(true); };
  const stop = async () => {
    if (!supabase || !confirm('Turn off calendar sync? Calendars using the link stop updating.')) return;
    const { error } = await supabase.rpc('stop_calendar_feed');
    if (error) setError(friendly(error.message)); else { setToken(null); setOff(true); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-in slide-in-from-bottom-10 dark:bg-card sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-emerald-500 text-white"><CalendarDays size={18} /></div>
            <div className="min-w-0"><h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">Calendar sync</h2><p className="text-xs text-slate-500 dark:text-slate-400">Habits and to-dos in Google or iPhone Calendar</p></div>
          </div>
          <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20} /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 pb-[max(env(safe-area-inset-bottom),20px)]">
          {busy ? <div className="flex justify-center py-10"><Loader2 size={24} className="animate-spin text-primary" /></div>
          : error ? <p className="flex items-start gap-2 rounded-2xl bg-red-50 p-4 text-sm font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}</p>
          : off ? (
            <div className="space-y-3 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">Calendar sync is off. Remove "Daily Coach" from your calendar app too.</p>
              <button onClick={() => load()} className="btn-primary w-full">Turn on again</button>
            </div>
          ) : token && (<>
            <a href={google} target="_blank" rel="noopener noreferrer" className="btn-primary w-full">Add to Google Calendar</a>
            <a href={webcal} className="btn-ghost w-full">Add to iPhone Calendar</a>
            <div className="rounded-2xl bg-slate-50 p-3 dark:bg-white/[0.04]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Your private link</p>
              <p className="mt-1 break-all font-mono text-[11px] text-slate-600 dark:text-slate-300">{https}</p>
              <button onClick={copy} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary dark:text-primary-400">{copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy link</>}</button>
            </div>
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              <li>• Habits show as repeating events at their time; to-dos with a date show on that day.</li>
              <li>• Calendars refresh the link themselves: Google every few hours, iPhone as set in Settings → Calendar → Accounts.</li>
              <li>• Anyone with the link can see these events. Don't share it; make a new one if you did.</li>
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={reset} className="btn-ghost !py-2.5 !text-xs"><RefreshCw size={14} /> New link</button>
              <button onClick={stop} className="btn-ghost !py-2.5 !text-xs !text-red-600 dark:!text-red-400"><Power size={14} /> Turn off</button>
            </div>
          </>)}
        </div>
      </div>
    </div>
  );
};

export default CalendarSheet;
