import { useState } from 'react';
import { router } from 'expo-router';
import { qtyText } from '@/lib/consumableText';
import { consumableApi } from '@/services/consumableApi';
import type { ConsumableDraft, ConsumableItem } from '@/types/consumable';
import { useSend } from './useSend';

const draftOf = (item?: ConsumableItem): ConsumableDraft => ({
  name: item?.name ?? '',
  unit: item?.unit ?? 'PCS',
  category: item?.category ?? '',
  minLevel: Number(item?.minLevel) > 0 ? qtyText(item?.minLevel ?? 0) : '',
  isActive: item?.isActive ?? true,
});

/** Adds an item, or edits the one given. */
export function useConsumableItemForm(item?: ConsumableItem) {
  const [draft, setDraft] = useState(() => draftOf(item));
  const [nameError, setNameError] = useState<string>();
  const { busyWith, send } = useSend<'save' | 'remove'>();

  const change = (changes: Partial<ConsumableDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    if (changes.name !== undefined) setNameError(undefined);
  };

  const save = async () => {
    const name = draft.name.trim();
    if (!name) {
      setNameError('Enter the name');
      return;
    }
    const isSaved = await send('save', async () => {
      await consumableApi.saveItem({ ...draft, name, minLevel: draft.minLevel || '0' }, item?.id);
      return `${name.toUpperCase()} saved`;
    });
    if (isSaved) router.back();
  };

  const remove = async () => {
    if (!item) return;
    const isDeleted = await send('remove', async () => {
      await consumableApi.deleteItem(item.id);
      return `${item.name} deleted`;
    });
    if (isDeleted) router.back();
  };

  return { draft, change, nameError, busyWith, save, remove };
}
