// The lines of a journal transfer the way iCAFFE's Raise - Journal and Accept - Journal pages have them: Account
// Name, Amount, Dr / Cr and Docket No. are put in the grid with Add; Select brings a line back to change it, Delete
// takes it out.
import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Btn, Grid, inr } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { LINE_BOXES, blankLine, lineProblem, lineTotals } from '../branchTransferBoxes';

const iconButton = (name, Icon, onClick, tone) => (
  <button type="button" title={name} aria-label={name} className={'tw:inline-flex tw:size-5 tw:items-center tw:justify-center ' + tone} onClick={onClick}><Icon className="tw:size-3.5" /></button>
);

/**
 * `lines` / `onLines` are the lines of the voucher; `look.ledger` the accounts to pick from; `needsTarget` + `toBranch`
 * make Add ask for the branch first (Raise); `lockedNote` switches Add off and says why (Accept, before a transfer
 * is picked); `onProblem` says what stops an Add.
 */
export function JournalLines({ lines, onLines, look, idPrefix, needsTarget, toBranch, lockedNote, onProblem }) {
  const [entry, setEntry] = useState(blankLine);
  // the line of the grid the boxes hold, when one was brought back with Select
  const [editAt, setEditAt] = useState(-1);
  const [boxKey, setBoxKey] = useState(0);
  const nameOf = (ledgerId) => (look.ledger.find((ledger) => String(ledger.id) === String(ledgerId)) || {}).name || '';
  const reset = () => { setEntry(blankLine()); setEditAt(-1); setBoxKey((count) => count + 1); };

  const add = () => {
    const problem = lockedNote || lineProblem(entry, needsTarget, toBranch);
    if (problem) { onProblem(problem); return; }
    const line = { ...entry, accountName: nameOf(entry.ledgerId) };
    onLines(editAt >= 0 ? lines.map((old, index) => (index === editAt ? line : old)) : [...lines, line]);
    onProblem('');
    reset();
  };
  const select = (index) => { setEntry({ ledgerId: lines[index].ledgerId, amount: lines[index].amount, dc: lines[index].dc, docketNo: lines[index].docketNo }); setEditAt(index); setBoxKey((count) => count + 1); };
  const remove = (index) => { onLines(lines.filter((line, at) => at !== index)); if (editAt >= 0) reset(); };

  const totals = lineTotals(lines);
  const amount = (line, dc) => (line.dc === dc ? inr(line.amount) : '');
  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-2.5">
        <div key={boxKey} className="tw:min-w-[320px] tw:flex-1"><BoxGrid boxes={LINE_BOXES} idPrefix={idPrefix} look={look} valueOf={(box) => entry[box.key]} onChange={(box, value) => setEntry((old) => ({ ...old, [box.key]: value }))} /></div>
        <Btn kind="primary" onClick={add}><Plus /> {editAt >= 0 ? 'Update' : 'Add'}</Btn>
      </div>
      <Grid title={<span id={idPrefix + '-lines'}>{'Lines (' + lines.length + ')'}</span>} maxHeight={220} rows={lines} rowKey={(line, index) => index} activeKey={editAt >= 0 ? editAt : undefined} empty="No line yet - fill the boxes above and press Add"
        foot={lines.length ? ['', '', 'Total', inr(totals.debit), inr(totals.credit), ''] : null}
        cols={[
          { label: 'Select', w: 50, render: (line, index) => iconButton('Select line ' + (index + 1), Pencil, () => select(index), 'tw:text-primary') },
          { label: 'Delete', w: 50, render: (line, index) => iconButton('Delete line ' + (index + 1), Trash2, () => remove(index), 'tw:text-destructive') },
          { label: 'Account Name', wrap: true, render: (line) => <b>{line.accountName || nameOf(line.ledgerId)}</b> },
          { label: 'Debit', right: true, render: (line) => amount(line, 'Dr') }, { label: 'Credit', right: true, render: (line) => amount(line, 'Cr') },
          { label: 'Docket No.', render: (line) => line.docketNo },
        ]} />
    </div>
  );
}
