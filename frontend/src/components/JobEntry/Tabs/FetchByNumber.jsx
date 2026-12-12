import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Button, Input } from '@/components/ui';

// Brings the open row into view inside the grid's own scroll box; the page itself stays where it is
const showOpenRow = (grid) => {
  const row = grid?.querySelector('tr[aria-selected="true"], tr[data-state="selected"]');
  if (!row) return;
  let box = row.parentElement;
  while (box && grid.contains(box) && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (!box || !grid.contains(box)) return; // every row is in view already
  const rowEdge = row.getBoundingClientRect();
  const boxEdge = box.getBoundingClientRect();
  box.scrollTop += rowEdge.top - boxEdge.top - (boxEdge.height - rowEdge.height) / 2;
};

// "3 of 12 [Fetch Item]" (11-Dec-2026): type the number of a row and press Fetch or Enter - the row opens in the form
// below, the same as a click on it in the grid. Until something is typed the first box shows the row that is open.
// onFetch(typed text) opens the row and answers true; on anything else the typed number stays to be corrected.
export default function FetchByNumber({ what, openPosition, total, onFetch, hint, gridRef }) {
  const [typed, setTyped] = useState(null); // { text, at }: what was typed while row "at" was the open one
  const [fetched, setFetched] = useState(0);
  const text = typed && typed.at === openPosition ? typed.text : String(openPosition);

  // after the fetched row is on the screen: a long list is rolled to it
  useEffect(() => {
    if (fetched) showOpenRow(gridRef?.current);
  }, [fetched, gridRef]);

  const fetchTyped = async () => {
    if (!(await onFetch(text))) return;
    setTyped(null);
    setFetched((count) => count + 1);
  };

  return (
    <div className="tw:flex tw:items-center tw:gap-1">
      <Input
        inputMode="numeric" autoComplete="off" aria-label={`${what} number to fetch`} title={hint}
        className="tw:w-16 tw:text-center" value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setTyped({ text: event.target.value, at: openPosition })}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); fetchTyped(); } }}
      />
      <span>of</span>
      <Input readOnly tabIndex={-1} title={`${what}s in this job`} className="tw:w-16 tw:text-center" value={total} />
      <Button className="tw:ml-1" onClick={fetchTyped} title={hint}><Search /> Fetch {what}</Button>
    </div>
  );
}
