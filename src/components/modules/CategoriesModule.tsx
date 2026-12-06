import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Code2, Edit3, Plus, Save, Sparkles, Tags, Trash2, X } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { AppCategory, RawJsonTarget } from '../../types/honybee';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';

interface CategoriesModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
}

function slugifyId(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || `cat_${Date.now()}`;
}

export function CategoriesModule({ onOpenRawJson }: CategoriesModuleProps) {
  const { appConfig, saveCategory, deleteCategory, seedDefaultCategories } = useFirebaseData();
  const { toast } = useToast();

  const categories = appConfig.categories;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('✨');
  const [subtitle, setSubtitle] = useState('');
  const [sortOrder, setSortOrder] = useState(String(categories.length + 1));
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<AppCategory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setEmoji('✨');
    setSubtitle('');
    setSortOrder(String(categories.length + 1));
    setIsActive(true);
  };

  const handleEdit = (cat: AppCategory) => {
    setEditingId(cat.id);
    setName(cat.name);
    setEmoji(cat.emoji);
    setSubtitle(cat.subtitle);
    setSortOrder(String(cat.sortOrder));
    setIsActive(cat.isActive);
  };

  const handleMoveCategory = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= categories.length) return;
    const current = categories[index];
    const neighbor = categories[targetIdx];
    try {
      await Promise.all([
        saveCategory({ ...current, sortOrder: neighbor.sortOrder }),
        saveCategory({ ...neighbor, sortOrder: current.sortOrder }),
      ]);
      toast('info', 'Category order updated');
    } catch (err) {
      toast('error', 'Failed to reorder category', toSafeErrorMessage(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast('error', 'Category name is required');
      return;
    }
    setSaving(true);
    try {
      const id = editingId || slugifyId(name);
      await saveCategory({
        id,
        name: name.trim(),
        emoji: emoji.trim() || '✨',
        subtitle: subtitle.trim(),
        sortOrder: Number(sortOrder) || categories.length + 1,
        isActive,
      });
      toast(
        'success',
        editingId ? 'Category updated' : 'Category added',
        `Saved to /appConfig/categories/${id}`
      );
      resetForm();
    } catch (err) {
      toast('error', 'Failed to save category', toSafeErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat: AppCategory) => {
    try {
      await saveCategory({ ...cat, isActive: !cat.isActive });
      toast('info', `${cat.name} ${!cat.isActive ? 'activated' : 'hidden'}`);
    } catch (err) {
      toast('error', 'Failed to toggle category', toSafeErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await deleteCategory(confirmDelete.id);
      if (editingId === confirmDelete.id) resetForm();
      toast('success', 'Category deleted', `Removed ${confirmDelete.name}`);
      setConfirmDelete(null);
    } catch (err) {
      toast('error', 'Delete failed', toSafeErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDefaultCategories();
      toast('success', 'Default categories seeded', 'Chill, Personal, Friendly, Sexual added.');
    } catch (err) {
      toast('error', 'Seed failed', toSafeErrorMessage(err));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Dynamic Categories
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Control discovery &amp; room mood categories synced live with{' '}
            <span className="font-mono text-zinc-300">/appConfig/categories</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {categories.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeed()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {seeding ? 'Seeding...' : 'Seed 4 Default Categories'}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onOpenRawJson({
                title: 'Categories (/appConfig/categories)',
                path: 'appConfig/categories',
                data: appConfig.raw.categories ?? {},
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-amber-400 transition-colors"
          >
            <Code2 className="h-3.5 w-3.5" />
            Raw JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Add / Edit Category Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-4"
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <h3 className="font-display text-base font-semibold text-zinc-100">
              {editingId ? 'Edit Category' : 'Add Category'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-3">
            <div className="col-span-1">
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Emoji</label>
              <input
                type="text"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                maxLength={8}
                placeholder="🔥"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-center text-base text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div className="col-span-3">
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Category Name</label>
              <input
                type="text"
                required
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Chill, Personal, Friendly"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Subtitle</label>
            <input
              type="text"
              maxLength={120}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Short description shown under the category card"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Sort Order</label>
              <input
                type="number"
                min={0}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-300">Active</span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
          >
            {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {saving ? 'Saving...' : editingId ? 'Update Category' : 'Add Category'}
          </button>
        </form>

        {/* Live Categories Table */}
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] xl:col-span-8">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <div className="flex items-center gap-2">
              <Tags className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Active &amp; Configured Categories
              </h3>
            </div>
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {categories.length} total
            </span>
          </div>

          {categories.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-3">
              <p className="text-sm text-zinc-500">
                No categories found in <span className="font-mono">/appConfig/categories</span>.
              </p>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeed()}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Seed Default Categories (Chill, Personal, Friendly, Sexual)
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-500">
                    <th className="px-5 py-3">Order</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Subtitle</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {categories.map((cat, idx) => (
                    <tr key={cat.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 font-mono text-xs text-zinc-400 tabular-nums">
                        <div className="inline-flex items-center gap-1.5">
                          <span>#{cat.sortOrder}</span>
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => void handleMoveCategory(idx, -1)}
                              aria-label={`Move ${cat.name} up`}
                              className="rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === categories.length - 1}
                              onClick={() => void handleMoveCategory(idx, 1)}
                              aria-label={`Move ${cat.name} down`}
                              className="rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg leading-none" aria-hidden="true">
                            {cat.emoji}
                          </span>
                          <div>
                            <p className="font-medium text-zinc-100">{cat.name}</p>
                            <p className="font-mono text-[11px] text-zinc-500">{cat.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-zinc-400 max-w-xs truncate">
                        {cat.subtitle || '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={cat.isActive}
                          onClick={() => void handleToggleActive(cat)}
                          className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                            cat.isActive
                              ? 'bg-emerald-500/12 text-emerald-400'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              cat.isActive ? 'bg-emerald-400' : 'bg-zinc-500'
                            }`}
                          />
                          {cat.isActive ? 'Active' : 'Hidden'}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(cat)}
                            aria-label={`Edit ${cat.name}`}
                            className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-400"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(cat)}
                            aria-label={`Delete ${cat.name}`}
                            className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title={`Delete category "${confirmDelete?.name}"?`}
        description="This removes the category immediately from /appConfig/categories in Firebase."
        confirmLabel="Delete Category"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
