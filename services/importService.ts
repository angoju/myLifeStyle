import { Habit } from '../types';
import { getCategories, addCategory, addSubItem, getHabits, saveHabits } from './storageService';

// Bulk import of habits from CSV or Excel.
//
// Columns (header names are matched loosely, any order):
//   Category    - optional when importing into one category
//   Habit       - required (also accepts Name, Item, Title, Medicine)
//   Time        - "07:00", "7:30 PM", "7am". Rows without a time are added to the
//                 category's item list only, not as daily habits.
//   Days        - "Everyday" (default), "Weekdays", "Weekends", or "Mon, Wed, Fri"
//   Description - optional (also accepts Notes, Dose, Details)

export type ImportAction = 'habit' | 'item' | 'skip' | 'error';

export interface ImportRow {
  line: number;
  category: string;
  title: string;
  time: string | null;
  days: number[];
  description: string;
  action: ImportAction;
  note?: string;
}

const HEADER_ALIASES: Record<string, string[]> = {
  category: ['category', 'categories', 'group', 'type'],
  title: ['habit', 'name', 'item', 'title', 'task', 'medicine', 'activity'],
  time: ['time', 'at', 'when', 'reminder', 'reminder time'],
  days: ['days', 'day', 'repeat', 'frequency', 'schedule'],
  description: ['description', 'notes', 'note', 'dose', 'dosage', 'details', 'qty', 'quantity'],
};

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const EVERYDAY = [0, 1, 2, 3, 4, 5, 6];

const norm = (s: unknown) => String(s ?? '').trim();

export const parseTime = (raw: unknown): string | null | 'invalid' => {
  if (typeof raw === 'number' && raw >= 0) {
    // Excel stores times as a fraction of a day (date-times carry the date before the point).
    const mins = Math.round((raw % 1) * 24 * 60);
    return `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  const s = norm(raw).toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?(am|pm|a|p)?$/);
  if (!m) return 'invalid';
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const ap = m[3];
  if (ap) {
    if (h < 1 || h > 12) return 'invalid';
    if (ap.startsWith('p') && h !== 12) h += 12;
    if (ap.startsWith('a') && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return 'invalid';
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
};

export const parseDays = (raw: unknown): number[] | 'invalid' => {
  const s = norm(raw).toLowerCase();
  if (!s || ['everyday', 'every day', 'daily', 'all', 'all days'].includes(s)) return EVERYDAY;
  if (['weekdays', 'weekday', 'mon-fri', 'monday-friday'].includes(s)) return [1, 2, 3, 4, 5];
  if (['weekends', 'weekend', 'sat-sun', 'sat,sun'].includes(s)) return [0, 6];
  const parts = s.split(/[\s,;/|]+/).filter(Boolean);
  const out = new Set<number>();
  for (const p of parts) {
    const idx = DAY_NAMES.findIndex(d => p.startsWith(d));
    if (idx === -1) return 'invalid';
    out.add(idx);
  }
  return out.size ? [...out].sort((a, b) => a - b) : 'invalid';
};

// Minimal RFC 4180 CSV parser (quotes, escaped quotes, CRLF).
export const parseCsv = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [], field = '', inQuotes = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim() !== ''));
};

// Reads a CSV or Excel file into a header row plus data rows.
export const readSpreadsheet = async (file: File): Promise<unknown[][]> => {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type === 'text/csv') {
    return parseCsv(await file.text());
  }
  if (/\.(xlsx|xls|xlsm|ods)$/.test(name)) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    if (!ws) return [];
    return (XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }) as unknown[][])
      .filter(r => r.some(v => norm(v) !== ''));
  }
  throw new Error('Please choose a .csv or Excel (.xlsx / .xls) file.');
};

const mapHeaders = (header: unknown[]): Record<string, number> => {
  const map: Record<string, number> = {};
  header.forEach((h, i) => {
    const key = norm(h).toLowerCase();
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (map[field] === undefined && aliases.includes(key)) map[field] = i;
    }
  });
  return map;
};

// Turns raw rows into a preview of what will happen to each one. Nothing is saved.
export const planImport = (table: unknown[][], fixedCategory?: string): { rows: ImportRow[]; error?: string } => {
  if (table.length === 0) return { rows: [], error: 'The file is empty.' };
  const cols = mapHeaders(table[0]);
  if (cols.title === undefined) {
    return { rows: [], error: 'Could not find a "Habit" column. Download the sample file to see the expected columns.' };
  }
  if (!fixedCategory && cols.category === undefined) {
    return { rows: [], error: 'Could not find a "Category" column. Add one, or import from inside a category.' };
  }

  const cats = getCategories();
  const habits = getHabits();
  const seen = new Set<string>();

  const rows = table.slice(1).map((r, i): ImportRow => {
    const cell = (f: string) => (cols[f] === undefined ? '' : r[cols[f]]);
    const rawCat = fixedCategory || norm(cell('category'));
    const existingCat = cats.find(c => c.name.toLowerCase() === rawCat.toLowerCase());
    const category = existingCat?.name || rawCat;
    const title = norm(cell('title'));
    const description = norm(cell('description'));
    const base = { line: i + 2, category, title, description, time: null as string | null, days: EVERYDAY };

    if (!title) return { ...base, action: 'error', note: 'Missing habit name' };
    if (!category) return { ...base, action: 'error', note: 'Missing category' };

    const time = parseTime(cell('time'));
    if (time === 'invalid') return { ...base, action: 'error', note: `Time "${norm(cell('time'))}" not understood` };
    const days = parseDays(cell('days'));
    if (days === 'invalid') return { ...base, action: 'error', note: `Days "${norm(cell('days'))}" not understood` };

    const key = `${category.toLowerCase()}|${title.toLowerCase()}|${time ?? ''}`;
    if (seen.has(key)) return { ...base, time, days, action: 'skip', note: 'Duplicate row in file' };
    seen.add(key);

    if (time) {
      const dup = habits.some(h => h.category.toLowerCase() === category.toLowerCase() && h.title.toLowerCase() === title.toLowerCase() && h.time === time);
      if (dup) return { ...base, time, days, action: 'skip', note: 'Already in your habits' };
      return { ...base, time, days, action: 'habit', note: existingCat ? undefined : 'New category' };
    }
    const itemExists = existingCat?.items.some(it => it.name.toLowerCase() === title.toLowerCase());
    if (itemExists) return { ...base, days, action: 'skip', note: 'Already in category list' };
    return { ...base, days, action: 'item', note: existingCat ? undefined : 'New category' };
  });

  return { rows };
};

const newId = () => Math.random().toString(36).substr(2, 9);

// Saves the planned rows. Returns how many habits and list items were added.
export const applyImport = (rows: ImportRow[]): { habits: number; items: number; categories: number } => {
  let catCount = 0;
  const known = () => getCategories();
  const ensureCategory = (name: string) => {
    let cat = known().find(c => c.name.toLowerCase() === name.toLowerCase());
    if (!cat) {
      addCategory(name);
      catCount++;
      cat = known().find(c => c.name.toLowerCase() === name.toLowerCase());
    }
    return cat!;
  };

  const habits = getHabits();
  let habitCount = 0, itemCount = 0;
  rows.forEach(r => {
    if (r.action !== 'habit' && r.action !== 'item') return;
    const cat = ensureCategory(r.category);
    if (!cat.items.some(it => it.name.toLowerCase() === r.title.toLowerCase())) {
      addSubItem(cat.id, r.title);
      if (r.action === 'item') itemCount++;
    }
    if (r.action === 'habit' && r.time) {
      const habit: Habit = {
        id: newId(),
        title: r.title,
        time: r.time,
        category: cat.name,
        description: r.description,
        frequency: r.days,
        enabled: true,
      };
      habits.push(habit);
      habitCount++;
    }
  });
  if (habitCount) saveHabits(habits);
  return { habits: habitCount, items: itemCount, categories: catCount };
};

const SAMPLE: (string)[][] = [
  ['Category', 'Habit', 'Time', 'Days', 'Description'],
  ['Medicine', 'BP Tablet', '08:00', 'Everyday', '1 tablet after breakfast'],
  ['Medicine', 'Vitamin D', '09:00', 'Sun', '60K IU weekly'],
  ['Supplements', 'Omega-3', '13:30', 'Weekdays', 'With lunch'],
  ['Fitness', 'Evening Walk', '6:30 PM', 'Mon, Wed, Fri', '30 minutes'],
  ['Morning Routine', 'Warm Water + Lemon', '6:00 AM', 'Everyday', ''],
  ['Medicine', 'Eye Drops', '', '', 'No time = added to the Medicine list only'],
];

const sampleFor = (fixedCategory?: string) => {
  if (!fixedCategory) return SAMPLE;
  const own = SAMPLE.slice(1).filter(r => r[0].toLowerCase() === fixedCategory.toLowerCase());
  const rows = (own.length ? own : SAMPLE.slice(1, 5)).map(r => r.slice(1));
  return [['Habit', 'Time', 'Days', 'Description'], ...rows];
};

export const download = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadSampleCsv = (fixedCategory?: string) => {
  const csv = sampleFor(fixedCategory).map(r => r.map(v => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\r\n');
  download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), 'habits-template.csv');
};

export const downloadSampleExcel = async (fixedCategory?: string) => {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet(sampleFor(fixedCategory));
  ws['!cols'] = [{ wch: 18 }, { wch: 22 }, { wch: 10 }, { wch: 16 }, { wch: 40 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Habits');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  download(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'habits-template.xlsx');
};
