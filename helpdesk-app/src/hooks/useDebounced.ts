import { useEffect, useState } from 'react';

const TYPING_PAUSE_MS = 400;

/** What is typed, once the typing pauses: so that not every letter becomes a call to the server. */
export function useDebounced(text: string) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}
