import { useState } from 'react';
import type { ConsumableItem, ConsumableTarget } from '@/types/consumable';

/** Where something goes in consumable stock: the item of the same name when there is one, else a new one. */
export function useConsumableTarget(name: string, items: ConsumableItem[]) {
  const [target, setTarget] = useState<ConsumableTarget>(() => {
    const newItemName = name.trim().toUpperCase();
    return { itemId: items.find((item) => item.name === newItemName)?.id ?? null, newItemName, unit: 'PCS' };
  });
  const [nameError, setNameError] = useState<string>();

  const changeTarget = (changes: Partial<ConsumableTarget>) => {
    setTarget((current) => ({ ...current, ...changes }));
    setNameError(undefined);
  };

  /** False, with the message at its box, while a new item has no name. */
  const checkTarget = () => {
    const isFine = target.itemId !== null || target.newItemName.trim() !== '';
    setNameError(isFine ? undefined : 'Enter the name');
    return isFine;
  };

  return { target, changeTarget, checkTarget, nameError };
}
