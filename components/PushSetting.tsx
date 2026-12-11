import React, { useEffect, useState } from 'react';
import { Smartphone, Loader2, Share, PlusSquare } from 'lucide-react';
import { PushState, getPushState, enablePush, disablePush, sendTestPush } from '../services/pushService';

// "Phone notifications": reminders sent by the server, so they arrive while the app is closed.
const PushSetting: React.FC = () => {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { getPushState().then(setState); }, []);

  const run = async (fn: () => Promise<PushState | void>, okText?: string) => {
    setBusy(true); setMsg(null);
    try {
      const next = await fn();
      if (next) setState(next);
      if (okText) setMsg({ ok: true, text: okText });
      if (next === 'denied') setMsg({ ok: false, text: 'Notifications are blocked. Allow them for this app in your phone settings.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;

  const note: Record<PushState, string> = {
    on: 'On for this device. Reminders arrive at their time even when the app is closed.',
    off: 'Get each reminder on this phone even when the app is closed or the screen is locked.',
    denied: 'Notifications are blocked for this app. Allow them in your phone or browser settings.',
    'needs-install': 'On iPhone, add the app to your Home Screen first, then open it from there and turn this on.',
    unsupported: "This browser can't receive notifications while closed. Try Chrome on Android, or the Home Screen app on iPhone.",
  };

  return (
    <div className="flex items-start gap-3 p-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"><Smartphone size={18} /></div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Phone notifications</p>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{note[state]}</p>
        {state === 'needs-install' && (
          <p className="mt-2 flex flex-wrap items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Tap <Share size={13} className="inline" /> Share, then <PlusSquare size={13} className="inline" /> Add to Home Screen.
          </p>
        )}
        {state === 'on' && (
          <div className="mt-2 flex gap-4">
            <button disabled={busy} onClick={() => run(async () => { await sendTestPush(); }, 'Test sent. It should arrive in a few seconds.')} className="text-xs font-semibold text-primary hover:underline disabled:opacity-50 dark:text-primary-400">Send a test notification</button>
            <button disabled={busy} onClick={() => run(disablePush)} className="text-xs font-semibold text-slate-500 hover:underline disabled:opacity-50 dark:text-slate-400">Turn off</button>
          </div>
        )}
        {msg && <p className={`mt-2 text-xs font-medium ${msg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{msg.text}</p>}
      </div>
      {state === 'off' && (
        <button disabled={busy} onClick={() => run(enablePush, 'Phone notifications are on.')} className="btn-primary !px-3.5 !py-2 text-xs">
          {busy ? <Loader2 size={14} className="animate-spin" /> : 'Turn on'}
        </button>
      )}
      {state === 'on' && busy && <Loader2 size={16} className="mt-1 animate-spin text-slate-400" />}
    </div>
  );
};

export default PushSetting;
