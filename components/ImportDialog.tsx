import React, { useRef, useState } from 'react';
import { X, Upload, FileSpreadsheet, Download, CheckCircle2, AlertCircle, ListPlus, MinusCircle } from 'lucide-react';
import { ImportRow, readSpreadsheet, planImport, applyImport, downloadSampleCsv, downloadSampleExcel } from '../services/importService';
import { formatFrequency } from '../constants';

interface ImportDialogProps {
  // When set, every row goes into this category and the file needs no Category column.
  category?: string;
  onClose: () => void;
  onImported: () => void;
}

const ACTION_STYLE: Record<ImportRow['action'], { label: string; cls: string; icon: React.ElementType }> = {
  habit: { label: 'Habit', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400', icon: CheckCircle2 },
  item: { label: 'List item', cls: 'bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400', icon: ListPlus },
  skip: { label: 'Skip', cls: 'bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400', icon: MinusCircle },
  error: { label: 'Error', cls: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400', icon: AlertCircle },
};

const ImportDialog: React.FC<ImportDialogProps> = ({ category, onClose, onImported }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<{ habits: number; items: number; categories: number } | null>(null);

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setError(''); setRows(null); setResult(null); setFileName(file.name); setBusy(true);
    try {
      const table = await readSpreadsheet(file);
      const plan = planImport(table, category);
      if (plan.error) setError(plan.error);
      else if (plan.rows.length === 0) setError('No rows found under the header.');
      else setRows(plan.rows);
    } catch (e: any) {
      setError(e?.message || 'Could not read that file.');
    } finally {
      setBusy(false);
    }
  };

  const counts = rows ? {
    habit: rows.filter(r => r.action === 'habit').length,
    item: rows.filter(r => r.action === 'item').length,
    skip: rows.filter(r => r.action === 'skip').length,
    error: rows.filter(r => r.action === 'error').length,
  } : null;
  const addable = counts ? counts.habit + counts.item : 0;

  const confirm = () => {
    if (!rows) return;
    const res = applyImport(rows);
    setResult(res);
    setRows(null);
    onImported();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-card sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Import from CSV or Excel</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{category ? `Rows are added to ${category}` : 'Add many habits at once, in any category'}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20} /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {result ? (
            <div className="flex flex-col items-center py-10 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"><CheckCircle2 size={28} /></div>
              <p className="text-lg font-bold text-slate-900 dark:text-white">Import complete</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Added {result.habits} habit{result.habits === 1 ? '' : 's'}
                {result.items > 0 && <> and {result.items} list item{result.items === 1 ? '' : 's'}</>}
                {result.categories > 0 && <>, created {result.categories} new categor{result.categories === 1 ? 'y' : 'ies'}</>}.
              </p>
              <button onClick={onClose} className="btn-primary mt-6">Done</button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0]); }}
                className={`flex w-full flex-col items-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${dragging ? 'border-primary bg-primary-50/60 dark:bg-primary/10' : 'border-slate-200 hover:border-primary-400 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.03]'}`}
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400">
                  {fileName ? <FileSpreadsheet size={22} /> : <Upload size={22} />}
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{busy ? 'Reading file…' : fileName || 'Choose a file or drop it here'}</p>
                <p className="mt-1 text-xs text-slate-400">.csv, .xlsx or .xls · first sheet is used</p>
              </button>
              <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls,.xlsm,.ods,text/csv" className="hidden"
                onChange={e => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />

              <div className="rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                <p>
                  Columns: {!category && <b className="text-slate-700 dark:text-slate-200">Category, </b>}
                  <b className="text-slate-700 dark:text-slate-200">Habit</b>, Time, Days, Description.
                  Rows with a time become daily habits; rows without one are added to the category's list.
                  Days can be Everyday, Weekdays, Weekends or "Mon, Wed, Fri".
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button onClick={() => downloadSampleExcel(category)} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-white/[0.06] dark:text-slate-200 dark:ring-white/10">
                    <Download size={13} /> Sample Excel
                  </button>
                  <button onClick={() => downloadSampleCsv(category)} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-white/[0.06] dark:text-slate-200 dark:ring-white/10">
                    <Download size={13} /> Sample CSV
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
                </div>
              )}

              {rows && counts && (
                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="text-slate-500 dark:text-slate-400">Preview:</span>
                    {(Object.keys(counts) as ImportRow['action'][]).filter(k => counts[k] > 0).map(k => (
                      <span key={k} className={`rounded-full px-2 py-0.5 ${ACTION_STYLE[k].cls}`}>{counts[k]} {ACTION_STYLE[k].label.toLowerCase()}{counts[k] === 1 ? '' : 's'}</span>
                    ))}
                  </div>
                  <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/[0.08]">
                    <div className="max-h-72 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Row</th>
                            {!category && <th className="px-3 py-2 font-semibold">Category</th>}
                            <th className="px-3 py-2 font-semibold">Habit</th>
                            <th className="px-3 py-2 font-semibold">Time</th>
                            <th className="px-3 py-2 font-semibold">Days</th>
                            <th className="px-3 py-2 font-semibold">Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {rows.map(r => {
                            const st = ACTION_STYLE[r.action];
                            const Icon = st.icon;
                            return (
                              <tr key={r.line} className={r.action === 'error' ? 'bg-red-50/40 dark:bg-red-500/[0.04]' : ''}>
                                <td className="px-3 py-2 tabular-nums text-slate-400">{r.line}</td>
                                {!category && <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{r.category || '—'}</td>}
                                <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">
                                  {r.title || '—'}
                                  {r.description && <span className="block text-[11px] font-normal text-slate-400">{r.description}</span>}
                                </td>
                                <td className="px-3 py-2 tabular-nums text-slate-600 dark:text-slate-300">{r.time || '—'}</td>
                                <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{r.time ? formatFrequency(r.days) : '—'}</td>
                                <td className="px-3 py-2">
                                  <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${st.cls}`}><Icon size={11} /> {st.label}</span>
                                  {r.note && <span className="mt-0.5 block text-[10px] text-slate-400">{r.note}</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {!result && (
          <div className="flex gap-3 border-t border-slate-100 px-5 py-4 dark:border-white/[0.06]">
            <button onClick={onClose} className="btn-ghost flex-1 sm:flex-none">Cancel</button>
            <button onClick={confirm} disabled={!rows || addable === 0} className="btn-primary flex-1">
              <Upload size={16} /> {rows ? `Add ${addable} row${addable === 1 ? '' : 's'}` : 'Add rows'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImportDialog;
