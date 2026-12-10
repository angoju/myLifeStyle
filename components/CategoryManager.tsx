
import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, X, ChevronRight, ChevronLeft, Check, Upload } from 'lucide-react';
import ImportDialog from './ImportDialog';
import { 
  getCategories, addCategory, updateCategory, deleteCategory,
  addSubItem, updateSubItem, deleteSubItem 
} from '../services/storageService';
import { CategoryDef, SubItemDef } from '../types';

interface CategoryManagerProps {
  onClose: () => void;
}


const CategoryManager: React.FC<CategoryManagerProps> = ({ onClose }) => {
  const [categories, setCategories] = useState<CategoryDef[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CategoryDef | null>(null);
  const [loading, setLoading] = useState(true);

  // Edit States
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [newValue, setNewValue] = useState('');
  const [importFor, setImportFor] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setCategories(getCategories());
    setLoading(false);
    
    // Refresh selected category if open
    if (selectedCategory) {
        const updated = getCategories().find(c => c.id === selectedCategory.id);
        setSelectedCategory(updated || null);
    }
  };

  // --- Category Actions ---

  const handleAddCategory = () => {
    if (!newValue.trim()) return;
    try {
        addCategory(newValue.trim());
        setNewValue('');
        loadData();
    } catch (e: any) {
        alert(e.message);
    }
  };

  const handleUpdateCategory = (id: string) => {
    if (!editValue.trim()) return;
    try {
        updateCategory(id, editValue.trim());
    } catch (e: any) {
        alert(e.message);
        return;
    }
    setEditingId(null);
    loadData();
  };

  const handleDeleteCategory = (id: string) => {
    if (confirm("Delete this category? This will mark associated habits as 'Unassigned'.")) {
        deleteCategory(id, true);
        loadData();
        if (selectedCategory?.id === id) setSelectedCategory(null);
    }
  };

  // --- Sub-Item Actions ---

  const handleAddSubItem = () => {
    if (!selectedCategory || !newValue.trim()) return;
    addSubItem(selectedCategory.id, newValue.trim());
    setNewValue('');
    loadData();
  };

  const handleUpdateSubItem = (itemId: string) => {
    if (!selectedCategory || !editValue.trim()) return;
    updateSubItem(selectedCategory.id, itemId, editValue.trim());
    setEditingId(null);
    loadData();
  };

  const handleDeleteSubItem = (itemId: string) => {
    if (confirm("Delete this sub-item? Any active habits with this name will be removed.")) {
        deleteSubItem(selectedCategory!.id, itemId);
        loadData();
    }
  };

  // --- UI ---

  const startEdit = (id: string, currentVal: string) => {
      setEditingId(id);
      setEditValue(currentVal);
  };

  const rowCls = 'group flex items-center gap-2 rounded-xl px-3 py-2.5 transition hover:bg-slate-50 dark:hover:bg-white/[0.03]';
  const editInput = 'flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-primary-400 focus:ring-4 focus:ring-primary/10 dark:border-white/10 dark:bg-white/[0.06] dark:text-white';
  const submitAdd = () => (selectedCategory ? handleAddSubItem() : handleAddCategory());

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4">
      <div className="flex h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-card sm:h-[80vh] sm:rounded-3xl">

        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 dark:border-white/[0.06]">
            <div className="flex min-w-0 items-center gap-1">
                {selectedCategory && (
                    <button onClick={() => { setSelectedCategory(null); setEditingId(null); }} aria-label="Back" className="icon-btn"><ChevronLeft size={20} /></button>
                )}
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">{selectedCategory ? selectedCategory.name : 'Categories'}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{selectedCategory ? `${selectedCategory.items.length} items` : `${categories.length} categories`}</p>
                </div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setImportFor(selectedCategory ? selectedCategory.name : '')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary-50 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary-100 dark:bg-primary/15 dark:text-primary-400">
                <Upload size={14} /> Import
              </button>
              <button onClick={onClose} aria-label="Close" className="icon-btn"><X size={20}/></button>
            </div>
        </div>

        <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
            {!selectedCategory && categories.map(cat => (
                <div key={cat.id} className={rowCls}>
                    {editingId === cat.id ? (
                        <>
                            <input autoFocus value={editValue} onChange={e => setEditValue(e.target.value)}
                              onKeyDown={e => e.key === 'Enter' && handleUpdateCategory(cat.id)} className={editInput} />
                            <button onClick={() => handleUpdateCategory(cat.id)} aria-label="Save" className="icon-btn !text-emerald-600"><Check size={18}/></button>
                            <button onClick={() => setEditingId(null)} aria-label="Cancel" className="icon-btn"><X size={18}/></button>
                        </>
                    ) : (
                        <>
                            <button onClick={() => setSelectedCategory(cat)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500 dark:bg-white/[0.06] dark:text-slate-300">{cat.name.charAt(0).toUpperCase()}</span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{cat.name}</span>
                                <span className="block text-xs text-slate-400">{cat.items.length} items{cat.kind === 'sleep' ? ' · logs sleep' : cat.kind === 'duration' ? ' · logs minutes' : ''}</span>
                              </span>
                            </button>
                            <button onClick={() => setImportFor(cat.name)} aria-label={`Import into ${cat.name}`} title="Import CSV/Excel" className="icon-btn"><Upload size={16}/></button>
                            <button onClick={() => startEdit(cat.id, cat.name)} aria-label="Rename" className="icon-btn"><Edit2 size={16}/></button>
                            <button onClick={() => handleDeleteCategory(cat.id)} aria-label="Delete" className="icon-btn hover:!text-red-500"><Trash2 size={16}/></button>
                            <ChevronRight size={16} className="text-slate-300 dark:text-slate-600" />
                        </>
                    )}
                </div>
            ))}

            {selectedCategory && (
                 <>
                    {selectedCategory.items.length === 0 && (
                      <div className="py-14 text-center">
                        <p className="text-sm font-medium text-slate-500">No items yet</p>
                        <p className="mt-1 text-xs text-slate-400">Add one below or import a CSV/Excel file.</p>
                      </div>
                    )}
                    {selectedCategory.items.map(item => (
                        <div key={item.id} className={rowCls}>
                            {editingId === item.id ? (
                                <>
                                    <input autoFocus value={editValue} onChange={e => setEditValue(e.target.value)}
                                      onKeyDown={e => e.key === 'Enter' && handleUpdateSubItem(item.id)} className={editInput} />
                                    <button onClick={() => handleUpdateSubItem(item.id)} aria-label="Save" className="icon-btn !text-emerald-600"><Check size={18}/></button>
                                    <button onClick={() => setEditingId(null)} aria-label="Cancel" className="icon-btn"><X size={18}/></button>
                                </>
                            ) : (
                                <>
                                    <span className="flex-1 truncate text-sm font-medium text-slate-700 dark:text-slate-200">{item.name}</span>
                                    <button onClick={() => startEdit(item.id, item.name)} aria-label="Rename" className="icon-btn"><Edit2 size={16}/></button>
                                    <button onClick={() => handleDeleteSubItem(item.id)} aria-label="Delete" className="icon-btn hover:!text-red-500"><Trash2 size={16}/></button>
                                </>
                            )}
                        </div>
                    ))}
                 </>
            )}
        </div>

        <div className="border-t border-slate-100 p-3 dark:border-white/[0.06]">
            <div className="flex gap-2">
                <input
                    placeholder={selectedCategory ? `Add to ${selectedCategory.name}…` : 'New category name…'}
                    value={newValue}
                    onChange={e => setNewValue(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && submitAdd()}
                    className="field !py-3"
                />
                <button onClick={submitAdd} aria-label="Add" className="btn-primary !px-4 !py-3"><Plus size={20} /></button>
            </div>
        </div>
      </div>

      {importFor !== null && (
        <ImportDialog category={importFor || undefined} onClose={() => setImportFor(null)} onImported={loadData} />
      )}
    </div>
  );
};

export default CategoryManager;
