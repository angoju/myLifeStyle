import React, { useState } from 'react';
import { Sunrise, MoonStar, Clock } from 'lucide-react';
import { DigestSettings } from '../types';
import { getSettings, saveSettings } from '../services/storageService';
import { DEFAULT_DIGEST } from '../worker/schedule';
import { friendlyTime } from '../services/todoService';
import PickerField from './PickerField';

// Settings for the daily summary: a morning plan and an evening nudge about unfinished tasks.
const DigestSetting: React.FC<{ onChanged?: () => void }> = ({ onChanged }) => {
  const [d, setD] = useState<DigestSettings>(() => ({ ...DEFAULT_DIGEST, ...(getSettings().digest || {}) }));
  const update = (patch: Partial<DigestSettings>) => {
    const next = { ...d, ...patch };
    setD(next);
    saveSettings({ ...getSettings(), digest: next });
    onChanged?.();
  };
  const rows: { kind: 'morning' | 'evening'; icon: React.ReactNode; title: string; note: string }[] = [
    { kind: 'morning', icon: <Sunrise size={18} />, title: 'Morning plan', note: "Today's tasks and habits, and anything overdue" },
    { kind: 'evening', icon: <MoonStar size={18} />, title: 'Evening nudge', note: 'Only when tasks for today are still open' },
  ];
  return (
    <div className="space-y-3 p-4">
      <p className="text-sm font-semibold text-slate-900 dark:text-white">Daily summary</p>
      {rows.map(r => {
        const on = d[r.kind];
        const at = d[`${r.kind}At` as 'morningAt' | 'eveningAt'];
        return (
          <div key={r.kind} className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.03]">
            <div className="flex items-center gap-3">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${r.kind === 'morning' ? 'bg-amber-50 text-amber-500 dark:bg-amber-500/10' : 'bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10'}`}>{r.icon}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{r.title}{on ? ` · ${friendlyTime(at)}` : ''}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.note}</p>
              </div>
              <button type="button" role="switch" aria-checked={on} aria-label={r.title} onClick={() => update({ [r.kind]: !on } as Partial<DigestSettings>)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-primary' : 'bg-slate-200 dark:bg-white/10'}`}>
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
            {on && (
              <div className="mt-2.5">
                <PickerField type="time" label={`${r.title} time`} value={at} placeholder="Pick time" icon={<Clock size={16} />} display={friendlyTime(at)} clearable={false}
                  onChange={v => v && update({ [`${r.kind}At`]: v } as Partial<DigestSettings>)} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default DigestSetting;
