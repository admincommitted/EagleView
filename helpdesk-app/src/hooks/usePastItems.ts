import { useEffect, useRef, useState } from 'react';
import { purchaseApi } from '@/services/purchaseApi';
import type { PastItem } from '@/types/purchase';

const TYPING_PAUSE_MS = 400;
const MIN_LETTERS = 2;
const MAX_SHOWN = 4;

/** Items bought before that match the name being typed, with their last price. */
export function usePastItems() {
  const [pastItems, setPastItems] = useState<PastItem[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSearch = useRef(0);

  const forget = () => {
    clearTimeout(timer.current);
    lastSearch.current += 1;
    setPastItems([]);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (typed: string) => {
    const name = typed.trim();
    if (name.length < MIN_LETTERS) {
      forget();
      return;
    }
    clearTimeout(timer.current);
    lastSearch.current += 1;
    const current = lastSearch.current;
    timer.current = setTimeout(async () => {
      try {
        const found = await purchaseApi.pastItems(name);
        if (current === lastSearch.current) setPastItems(found.slice(0, MAX_SHOWN));
      } catch {
        // the item can be typed without the list too
      }
    }, TYPING_PAUSE_MS);
  };

  return { pastItems, search, forget };
}
