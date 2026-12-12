// Cloudflare Worker for the1243.com: serves the app and, once a minute, sends phone
// notifications for reminders that are due (Web Push), even when the app is closed.
import { buildPushPayload } from '@block65/webcrypto-web-push';
import { dueReminders, dueTodoReminders, dueDigests, Digest, Habit, Log, Todo, localParts, safeTz } from './schedule';
import { buildIcs } from './ics';

interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_SUBJECT: string;
  VAPID_PRIVATE_KEY: string; // secret
  PUSH_CRON_TOKEN: string;   // secret
}

interface Job {
  id: string; endpoint: string; p256dh: string; auth: string; tz: string; last_check: string;
  habits: Habit[] | null; settings: { notifications?: boolean; digest?: Partial<Digest> } | null; logs: Log[] | null;
  todos?: Todo[] | null; // present once supabase/todos.sql has been run
}

const MAX_CATCH_UP = 10 * 60 * 1000; // never send reminders older than 10 minutes

const rpc = async (env: Env, fn: string, args: Record<string, unknown>, bearer?: string) => {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${bearer ?? env.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${fn} failed: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};

const vapid = (env: Env) => ({ subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY });

// Returns the push service's HTTP status.
const sendPush = async (env: Env, sub: { endpoint: string; p256dh: string; auth: string }, data: object, ttl = 600) => {
  const payload = await buildPushPayload(
    { data: JSON.stringify(data), options: { ttl, urgency: 'high' } },
    { endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth } },
    vapid(env),
  );
  const res = await fetch(sub.endpoint, payload);
  return res.status;
};

export const runReminders = async (env: Env, now = Date.now()) => {
  const jobs: Job[] = await rpc(env, 'push_jobs', { p_token: env.PUSH_CRON_TOKEN });
  const checked: string[] = [];
  const gone: string[] = [];
  let sent = 0;
  for (const job of jobs) {
    checked.push(job.id);
    if (job.settings?.notifications === false) continue;
    const from = Math.max(new Date(job.last_check).getTime(), now - MAX_CATCH_UP);
    const due = [...dueReminders(job.habits ?? [], job.logs ?? [], job.tz, from, now), ...dueTodoReminders(job.todos ?? [], job.tz, from, now),
      ...dueDigests(job.settings?.digest, job.habits ?? [], job.logs ?? [], job.todos ?? [], job.tz, from, now)];
    for (const r of due) {
      try {
        const status = await sendPush(env, job, { title: r.title, body: r.body, tag: r.tag, url: '/' });
        if (status === 404 || status === 410) { gone.push(job.id); break; }
        if (status < 300) sent++;
        else console.warn('push rejected', status);
      } catch (err) {
        console.warn('push failed', err);
      }
    }
  }
  if (checked.length) await rpc(env, 'push_mark_checked', { p_token: env.PUSH_CRON_TOKEN, p_ids: checked, p_at: new Date(now).toISOString() });
  if (gone.length) await rpc(env, 'push_drop', { p_token: env.PUSH_CRON_TOKEN, p_ids: gone });
  return { devices: jobs.length, sent, dropped: gone.length };
};

// POST /api/push/test: a signed-in user asks for a test notification on their own device.
const handleTest = async (req: Request, env: Env) => {
  const auth = req.headers.get('Authorization') ?? '';
  const user = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: auth } });
  if (!user.ok) return Response.json({ error: 'Please sign in again.' }, { status: 401 });
  const body = await req.json().catch(() => null) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
  if (!body?.endpoint?.startsWith('https://') || !body.keys?.p256dh || !body.keys?.auth) {
    return Response.json({ error: 'Missing subscription.' }, { status: 400 });
  }
  const status = await sendPush(env, { endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth },
    { title: 'Notifications are on', body: "You'll get your reminders here, even when the app is closed.", tag: 'push-test', url: '/' }, 60);
  return Response.json({ ok: status < 300, status }, { status: status < 300 ? 200 : 502 });
};

// GET /api/cal/<token>.ics: the calendar feed (supabase/calendar.sql). The token is the only key.
const handleCalendar = async (token: string, env: Env) => {
  if (!/^[0-9a-f]{64}$/.test(token)) return new Response('Not found', { status: 404 });
  const rows = await rpc(env, 'calendar_feed_data', { p_token: token }) as { habits: any[]; todos: any[]; tz: string }[] | null;
  const row = rows?.[0];
  if (!row) return new Response('Not found', { status: 404 });
  const tz = safeTz(row.tz);
  const body = buildIcs(row.habits || [], row.todos || [], tz, localParts(Date.now(), tz).date);
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="daily-coach.ics"',
      'Cache-Control': 'private, max-age=900',
      'X-Robots-Tag': 'noindex',
    },
  });
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/push/test' && req.method === 'POST') {
      try { return await handleTest(req, env); } catch (err) { return Response.json({ error: String(err) }, { status: 500 }); }
    }
    const cal = url.pathname.match(/^\/api\/cal\/([^/.]+)\.ics$/);
    if (cal && (req.method === 'GET' || req.method === 'HEAD')) {
      try { return await handleCalendar(cal[1], env); } catch (err) { console.error('calendar feed', err); return new Response('Calendar feed unavailable', { status: 503 }); }
    }
    if (url.pathname.startsWith('/api/')) return Response.json({ error: 'Not found' }, { status: 404 });
    return env.ASSETS.fetch(req);
  },
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }) {
    ctx.waitUntil(runReminders(env).then(r => console.log('reminders', JSON.stringify(r))));
  },
};
