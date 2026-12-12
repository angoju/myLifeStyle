import React from 'react';
import { X } from 'lucide-react';

// A date/time box that looks the same on every phone. iPhone Safari draws native date/time
// inputs at its own size (an empty time input even collapses), so the native input sits
// invisibly on top of our own box: tapping it still opens the phone's own picker.
const PickerField: React.FC<{ type: 'date' | 'time'; label: string; value?: string; display?: string; placeholder: string; icon: React.ReactNode; onChange: (v: string | undefined) => void; clearable?: boolean }> =
  ({ type, label, value, display, placeholder, icon, onChange, clearable = true }) => (
    <div className="relative">
      <div className={`field flex h-[3.25rem] items-center gap-2 !py-0 ${value ? '' : '!text-slate-400'}`}>
        <span className={value ? 'text-primary dark:text-primary-400' : 'text-slate-400'}>{icon}</span>
        <span className="min-w-0 flex-1 truncate">{display || placeholder}</span>
      </div>
      <input type={type} aria-label={label} value={value || ''}
        onChange={e => onChange(e.target.value || undefined)}
        onClick={e => { try { (e.currentTarget as any).showPicker?.(); } catch { /* not allowed here */ } }}
        className="picker-overlay absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      {value && clearable && (
        <button type="button" onClick={() => onChange(undefined)} aria-label={`Clear ${label.toLowerCase()}`}
          className="absolute right-2 top-1/2 z-[1] -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10"><X size={15} /></button>
      )}
    </div>
  );

export default PickerField;
