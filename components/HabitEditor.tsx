
import React, { useState, useEffect, useRef } from 'react';
import { X, Check, Trash2, Search, Plus, ChevronDown, Settings2 } from 'lucide-react';
import { Habit } from '../types';
import { getCategories, addSubItem, getCategoryIdByName, initCategories } from '../services/storageService';
import CategoryManager from './CategoryManager';

// A note hint that fits what is being added, matched on the habit name first, then the category.
const NOTE_HINTS: [RegExp, string][] = [
  [/medic|tablet|pill|capsule|mg\b|syrup|vitamin|dose/i, 'e.g. 1 tablet after food'],
  [/yoga|stretch|surya|asana|pranayam/i, 'e.g. 20 min, sun salutations'],
  [/meditat|mindful|breath/i, 'e.g. 10 min guided breathing'],
  [/walk|run|jog|cycl|swim|cardio|step/i, 'e.g. 30 min or 5 km'],
  [/push|pull|squat|gym|workout|exercise|plank|fitness|strength/i, 'e.g. 3 sets of 15'],
  [/water|drink|hydrat/i, 'e.g. 8 glasses through the day'],
  [/read|book|study|learn/i, 'e.g. 20 pages or 30 min'],
  [/sleep|bed|nap/i, 'e.g. lights off by 10:30'],
  [/breakfast|lunch|dinner|meal|diet|food|eat|fruit/i, 'e.g. oats with fruit, no sugar'],
  [/journal|gratitude|write|diary/i, 'e.g. 3 things I am grateful for'],
  [/morning|routine/i, 'e.g. right after waking up'],
  [/evening|night/i, 'e.g. before dinner'],
  [/work|office|focus|deep/i, 'e.g. 2 focused hours, phone away'],
];
const notePlaceholder = (category: string, title: string) =>
  (NOTE_HINTS.find(([re]) => re.test(title)) || NOTE_HINTS.find(([re]) => re.test(category)))?.[1] || 'e.g. how much, how long, or any detail';

interface HabitEditorProps {
  initialHabit: Partial<Habit>;
  onSave: (habit: Partial<Habit>, addAnother?: boolean) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
  onCategoriesChanged?: () => void;
}

const HabitEditor: React.FC<HabitEditorProps> = ({ initialHabit, onSave, onDelete, onClose, onCategoriesChanged }) => {
  const [habit, setHabit] = useState<Partial<Habit>>({
    ...initialHabit,
    category: initialHabit.category || 'Morning Routine',
    frequency: initialHabit.frequency || [], // Default to empty array (unchecked)
  });

  const [categories, setCategories] = useState<any[]>([]);
  const [availableItems, setAvailableItems] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState(initialHabit.title || '');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showCatManager, setShowCatManager] = useState(false);
  
  const dropdownRef = useRef<HTMLDivElement>(null);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  useEffect(() => {
    // Ensure DB is ready
    initCategories();
    loadCategories();
  }, []);

  const loadCategories = () => {
    const cats = getCategories();
    setCategories(cats);
    // Refresh items for current selection
    if (habit.category) {
        const currentCat = cats.find(c => c.name === habit.category);
        if (currentCat) {
            setAvailableItems(currentCat.items.map((i: any) => i.name));
        } else {
            // Fallback if category was deleted or unassigned
            if (cats.length > 0) setHabit({ ...habit, category: cats[0].name });
        }
    }
  };

  useEffect(() => {
    if (habit.category) {
      const cat = categories.find(c => c.name === habit.category);
      if (cat) {
        setAvailableItems(cat.items.map((i: any) => i.name));
      }
    }
  }, [habit.category, categories]);

  // Handle outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSave = (addAnother = false) => {
    if (!searchQuery.trim()) {
        alert("Please select or enter a habit name");
        return;
    }
    
    // VALIDATION: Time
    if (!habit.time) {
        alert("Please select a time");
        return;
    }

    // VALIDATION: Repeat Days (Frequency)
    // Must have at least 1 day selected
    if (!habit.frequency || habit.frequency.length === 0) {
        alert("Please select at least one day.");
        return;
    }

    // Auto-add new custom item to the selected category
    const cat = categories.find(c => c.name === habit.category);
    if (cat) {
        const exists = cat.items.some((i: any) => i.name.toLowerCase() === searchQuery.toLowerCase());
        if (!exists) {
            addSubItem(cat.id, searchQuery);
        }
    }

    const { lastAdded: _drop, ...clean } = habit as any;
    onSave({
        ...clean,
        title: searchQuery,
        frequency: habit.frequency // Explicitly pass array
    }, addAnother);
  };

  const toggleDay = (dayIndex: number) => {
    setHabit(prev => {
        const currentDays = prev.frequency || [];
        let newDays;
        if (currentDays.includes(dayIndex)) {
            newDays = currentDays.filter(d => d !== dayIndex);
        } else {
            newDays = [...currentDays, dayIndex].sort((a, b) => a - b);
        }
        return { ...prev, frequency: newDays };
    });
  };

  const filteredItems = availableItems.filter(item => 
    item.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const presets: { label: string; days: number[] }[] = [
    { label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
    { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
    { label: 'Weekends', days: [0, 6] },
  ];
  const sameDays = (a: number[] = [], b: number[]) => a.length === b.length && b.every(d => a.includes(d));

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-in slide-in-from-bottom-10 dark:bg-card sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{habit.id ? 'Edit habit' : 'New habit'}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{habit.id ? 'Update the details below' : 'Pick from a category or type your own'}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20} /></button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div>
            <div className="mb-2 flex items-center justify-between">
                <label className="field-label !mb-0">Category</label>
                <button onClick={() => setShowCatManager(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline dark:text-primary-400">
                    <Settings2 size={13} /> Manage
                </button>
            </div>
            <div className="relative">
                <select value={habit.category} onChange={(e) => setHabit({...habit, category: e.target.value})} className="field appearance-none cursor-pointer pr-10">
                    {categories.map(cat => <option key={cat.id} value={cat.name}>{cat.name}</option>)}
                </select>
                <ChevronDown size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          <div ref={dropdownRef} className="relative z-10">
            <label className="field-label">Habit name</label>
            <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                <input
                    type="text"
                    value={searchQuery}
                    onClick={() => setIsDropdownOpen(true)}
                    onChange={(e) => { setSearchQuery(e.target.value); setIsDropdownOpen(true); }}
                    className="field !pl-11"
                    placeholder="Search or type custom..."
                />
            </div>
            {isDropdownOpen && (
                <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-white/10 dark:bg-slate-900">
                    {filteredItems.length > 0 ? (
                        filteredItems.map(item => (
                            <button key={item} onClick={() => { setSearchQuery(item); setIsDropdownOpen(false); }}
                                className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/[0.06]">
                                {item}
                            </button>
                        ))
                    ) : (
                        <div className="p-3 text-center">
                            <p className="mb-2 text-xs text-slate-400">Not in this category yet</p>
                            <button onClick={() => setIsDropdownOpen(false)} className="mx-auto flex items-center justify-center gap-1 text-sm font-semibold text-primary dark:text-primary-400">
                                <Plus size={14} /> Use "{searchQuery}"
                            </button>
                        </div>
                    )}
                </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="field-label">Time</label>
              <input type="time" value={habit.time || ''} onChange={e => setHabit({...habit, time: e.target.value})} className="field" />
            </div>
            <div>
                <label className="field-label">Note</label>
                <input type="text" value={habit.description || ''} onChange={e => setHabit({...habit, description: e.target.value})} className="field" placeholder={notePlaceholder(habit.category || '', searchQuery)} />
            </div>
          </div>

          <div>
            <label className="field-label">Repeat</label>
            <div className="mb-3 flex gap-2">
              {presets.map(p => (
                <button key={p.label} type="button" onClick={() => setHabit(prev => ({ ...prev, frequency: p.days }))}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${sameDays(habit.frequency, p.days) ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-300'}`}>
                  {p.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
                {days.map((day, idx) => {
                    const isSelected = (habit.frequency || []).includes(idx);
                    return (
                        <button type="button" key={day} onClick={() => toggleDay(idx)} aria-label={day} aria-pressed={isSelected}
                            className={`flex h-10 items-center justify-center rounded-xl text-xs font-bold transition-all active:scale-95 ${isSelected
                              ? 'bg-gradient-to-br from-primary-600 to-secondary text-white shadow-md shadow-primary/30'
                              : 'border border-slate-200 bg-white text-slate-400 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.03]'}`}>
                            {day.slice(0, 2)}
                        </button>
                    );
                })}
            </div>
          </div>
        </div>

        {(initialHabit as any).lastAdded && (
          <p role="status" className="row-in mx-5 mb-0 mt-1 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
            <Check size={14} strokeWidth={3} /> Added {(initialHabit as any).lastAdded} to {initialHabit.category}. Add the next one.
          </p>
        )}
        <div className="flex gap-3 border-t border-slate-100 px-5 py-4 dark:border-white/[0.06]">
            {habit.id && onDelete && (
              <button onClick={() => onDelete(habit.id!)} aria-label="Delete habit" className="flex items-center justify-center rounded-xl bg-red-50 px-4 text-red-600 transition hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400">
                <Trash2 size={20} />
              </button>
            )}
            {!habit.id && (
              <button onClick={() => handleSave(true)} className="btn-ghost shrink-0 !px-3.5 text-sm">
                <Plus size={16} strokeWidth={2.5} /> Save &amp; add another
              </button>
            )}
            <button onClick={() => handleSave()} className="btn-primary flex-1">
              <Check size={18} strokeWidth={2.5} /> Save
            </button>
        </div>
      </div>
    </div>

    {showCatManager && (
        <CategoryManager onClose={() => { setShowCatManager(false); loadCategories(); onCategoriesChanged?.(); }} />
    )}
    </>
  );
};

export default HabitEditor;
