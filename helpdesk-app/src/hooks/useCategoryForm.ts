import { useState } from 'react';
import { router } from 'expo-router';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { errorMessage } from '@/services/axiosInstance';
import { helpdeskApi } from '@/services/helpdeskApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import { showToast } from '@/store/toastStore';
import type { Category, CategoryDraft } from '@/types/helpdesk';

const NEW_CATEGORY: CategoryDraft = { type: 'IT', name: '', resolverIds: [], isActive: true, sortOrder: 0 };

const draftOf = ({ id, type, name, resolverIds, isActive, sortOrder }: Category): CategoryDraft => ({
  id,
  type,
  name,
  resolverIds,
  isActive,
  sortOrder,
});

/** Adds a category, or edits the one given. */
export function useCategoryForm(category?: Category) {
  const loadMe = useHelpdeskStore((state) => state.loadMe);
  const [draft, setDraft] = useState<CategoryDraft>(() => (category ? draftOf(category) : NEW_CATEGORY));
  const [nameError, setNameError] = useState('');
  const { data: users, error: usersError, refresh: loadUsers } = useLoadOnFocus(helpdeskApi.users);
  const [busyWith, setBusyWith] = useState<'save' | 'remove' | null>(null);

  const change = (changes: Partial<CategoryDraft>) => {
    if (changes.name !== undefined) setNameError('');
    setDraft((current) => ({ ...current, ...changes }));
  };

  const toggleResolver = (userId: number) =>
    setDraft((current) => ({
      ...current,
      resolverIds: current.resolverIds.includes(userId)
        ? current.resolverIds.filter((id) => id !== userId)
        : [...current.resolverIds, userId],
    }));

  const send = async (kind: 'save' | 'remove', work: () => Promise<string>) => {
    if (busyWith) return;
    setBusyWith(kind);
    try {
      const done = await work();
      await loadMe();
      showToast('success', done);
      router.back();
    } catch (error) {
      showToast('error', errorMessage(error));
    } finally {
      setBusyWith(null);
    }
  };

  const save = async () => {
    const name = draft.name.trim();
    if (!name) {
      setNameError('Enter the name of the category');
      return;
    }
    await send('save', async () => {
      await helpdeskApi.saveCategory({ ...draft, name });
      return `${name} saved`;
    });
  };

  const remove = async () => {
    if (!category) return;
    await send('remove', async () => {
      const { switchedOff } = await helpdeskApi.deleteCategory(category.id);
      return switchedOff ? `${category.name} has tickets - it is switched off` : `${category.name} removed`;
    });
  };

  return { draft, change, toggleResolver, nameError, users, usersError, loadUsers, busyWith, save, remove };
}
