# My Daily Lifestyle Coach

**Live:** [the1243.com](https://the1243.com)

A clean, mobile-first habit tracker for your daily routine: morning rituals, medicines, supplements, diet, fitness, study and sleep. Plan each habit for a time and the days it repeats, get reminded when it's due, tick it off, and watch your streaks grow.

It works in any modern browser on phone or desktop, in light and dark mode, and can be added to your phone's home screen like an app.

## Features

- **Today screen.** Your habits for today in time order, a progress ring, your current streak and what's up next. Mark each one Done or Skip, and undo either.
- **Categories.** Built-in Morning Routine, Supplements, Medicine, Diet, Fitness, Education, Sleep, Work and Mindfulness, each with ready-made items. Add, rename or delete categories and items as you like.
- **Time and sleep logging.** Education habits log minutes per session, and Sleep habits log hours and minutes. This still works after you rename those categories.
- **Streaks.** A streak for each habit (skipped and unscheduled days don't break it), plus your overall current and best streak.
- **Reminders.** An alert at each habit's time, but only for habits that aren't done or skipped yet. Settings has an on/off switch and a test button.
- **Insights.** Today's completion, your streaks, a 7-day chart, your top streaks, time spent on study and sleep, and recent activity.
- **History.** Everything you've logged, grouped by day.
- **CSV / Excel import.** Add many habits at once from Settings, or into a single category. You see a preview of every row before anything is saved, and you can download sample Excel and CSV templates.
- **Light and dark mode.**

### Import file format

| Column | Required | Example |
|---|---|---|
| Category | Yes, unless importing into one category | Medicine |
| Habit | Yes | BP Tablet |
| Time | No | `08:00`, `7:30 PM`, `7am` |
| Days | No (default: every day) | Everyday, Weekdays, Weekends, `Mon, Wed, Fri` |
| Description | No | 1 tablet after breakfast |

Rows with a time become daily habits. Rows without a time are added to that category's item list only. Rows with problems are flagged in the preview and skipped.

## Privacy

Your account and habits are stored in your browser on your own device. Nothing is sent to a server, so data isn't shared between devices. Clearing your browser data removes it.

## Admin page

Admins see a **Manage users** row in Settings (or open [the1243.com/admin](https://the1243.com/admin)). It lists every account with when they joined, last signed in and last synced, how many habits and logs they have and how many phones get reminders. An admin can search and filter, suspend an account (signs them out and blocks sign-in) or delete it with all its data. Every action is logged.

Setup is one SQL file: run [supabase/admin.sql](supabase/admin.sql) in the Supabase SQL Editor, then the last line in it with your own email to make yourself admin. The checks happen in the database (`is_admin()` against the `app_admins` table), so there is no secret key in the app or the Worker, and nobody can make themselves admin from the app. Admin accounts can't be suspended or deleted from the page.

## Tech stack

React 19, TypeScript, Vite, Tailwind CSS, Recharts and lucide-react icons. SheetJS reads Excel files, and it only loads when you import one. A small service worker handles notifications. The site is hosted on Cloudflare Workers (static assets).

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

The motivational quote on the Today screen can come from Gemini if you put `GEMINI_API_KEY=...` in `.env.local`. Without a key it shows a built-in quote. Don't add a key to the deployed site, because anyone could read it in the browser.

## Deployment

Every push to `main` deploys to [the1243.com](https://the1243.com) automatically, through Cloudflare's GitHub integration (build command `npm run build`, deploy command `npx wrangler deploy`). Settings are in [wrangler.toml](wrangler.toml), and cache and security headers are in [public/_headers](public/_headers).

To deploy by hand from a machine that is logged in with `npx wrangler login`:

```bash
npm run deploy
```

## Project structure

```
App.tsx                  App shell: Today screen, navigation, reminders
components/              Screens and dialogs (Auth, HabitCard, HabitEditor,
                         Dashboard/Insights, History, Settings,
                         CategoryManager, ImportDialog)
services/storageService  Local storage: users, habits, logs, categories, streaks
services/reminderService Reminder scheduling and notifications
services/importService   CSV / Excel parsing, preview and import
services/geminiService   Optional motivational quote
public/                  Service worker, manifest, icon, Cloudflare headers
```

## Calendar sync, error monitoring and security (Dec 2026)

- **Calendar sync** (Settings → Calendar sync): run [supabase/calendar.sql](supabase/calendar.sql). Each user gets a private link `/api/cal/<64-char token>.ics` served by the Worker; Google Calendar or iPhone Calendar subscribe to it. Habits become repeating events, to-dos with a date become events. "New link" revokes the old one.
- **Error monitoring**: run [supabase/monitoring.sql](supabase/monitoring.sql). Crashes seen in the app (signed-in users, max 30/hour each, kept 90 days) show under "App errors" on the admin page. A crash screen with a Reload button replaces the blank page. The same file adds an 8 MB size limit per account row.
- **Speed**: Tailwind is compiled at build time (`tailwind.config.js`, `index.css`) instead of the Tailwind CDN script, and libraries are split into their own cached files.
- **Security headers** in `public/_headers`: Content-Security-Policy (only this site, Supabase, Open-Meteo and Google Fonts), HSTS, Permissions-Policy.
- **Offline**: everything saves on the phone first. If the app opens without internet it keeps working, then pulls and merges the cloud copy before uploading when the connection returns (retries with back-off).
