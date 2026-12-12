import { supabase } from './supabaseClient';

// Error monitoring: crashes on people's phones are sent to Supabase (supabase/monitoring.sql)
// and listed on the admin page. Only for signed-in users; at most 10 reports per page load,
// each distinct message once. Nothing is sent about the person's habits or to-dos.

declare const __BUILD__: string;
const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';
const seen = new Set<string>();
let sent = 0;

// Noise from browser extensions, aborted fetches and similar that isn't a bug in the app.
const IGNORE = /ResizeObserver loop|dynamically imported module|Importing a module script failed|Script error\.?$|AbortError|Load failed|NetworkError|Failed to fetch|chrome-extension|moz-extension|safari-extension/i;

export const reportError = (err: unknown, where = '') => {
  try {
    const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : JSON.stringify(err));
    const message = `${where ? `[${where}] ` : ''}${e.message || String(err)}`.slice(0, 500);
    if (!supabase || IGNORE.test(message) || seen.has(message) || sent >= 10) return;
    seen.add(message); sent++;
    supabase.rpc('log_client_error', {
      p_message: message, p_stack: (e.stack || '').slice(0, 4000), p_url: location.pathname,
      p_version: BUILD, p_agent: navigator.userAgent.slice(0, 300),
    }).then(() => {}, () => {});
  } catch { /* never let reporting break the app */ }
};

export const installErrorReporter = () => {
  window.addEventListener('error', ev => reportError(ev.error || ev.message, 'error'));
  window.addEventListener('unhandledrejection', ev => reportError(ev.reason, 'promise'));
};
