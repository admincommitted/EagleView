import { useState } from 'react';
import { Button, Modal, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui';
import { invoiceSerialOf } from '../itemForm';

const schemeCodeOf = (scheme) => String(scheme || '').split(' ')[0] || '';
const toNumber = (value) => parseFloat(String(value ?? '').replace(/,/g, '')) || 0;
// the value of the line as the item list shows it: its Total FC, else quantity x rate / per
const valueOf = (item) => {
  const value = toNumber(item.totalFc || item.total) || (toNumber(item.qty) * toNumber(item.price ?? item.rate)) / (toNumber(item.per) || 1);
  return value ? value.toFixed(2) : '';
};

// iCAFFE's "Delete Multiple Item": the items of the job as a list with a tick each (and one tick for all); the ticked
// ones are deleted together. It opens with nothing ticked.
export default function DeleteItemsWindow({ items, onDelete, onClose }) {
  const [ticked, setTicked] = useState(() => new Set());
  const allTicked = items.length > 0 && ticked.size === items.length;
  const tick = (index) => setTicked((previous) => {
    const next = new Set(previous);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    return next;
  });
  const tickAll = () => setTicked(allTicked ? new Set() : new Set(items.map((item, index) => index)));
  return (
    <Modal
      open title="Delete Multiple Item" width={860} closeOnOutside={false} onClose={onClose}
      description="Tick the items to delete. The items left are numbered 1, 2, 3 ... again in each invoice."
      footer={(
        <>
          <span className="tw:mr-auto tw:text-[12px] tw:text-muted-foreground">{ticked.size} of {items.length} ticked</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="destructive" disabled={!ticked.size} onClick={() => onDelete(items.filter((item, index) => ticked.has(index)))}>Delete</Button>
        </>
      )}
    >
      <Table className="tw:text-[12px]" containerClassName="tw:max-h-[420px]">
        <TableHeader sticky>
          <TableRow>
            <TableHead className="tw:w-[54px] tw:text-center">
              <input type="checkbox" aria-label="Select all items" checked={allTicked} onChange={tickAll} />
            </TableHead>
            <TableHead className="tw:w-[60px] tw:text-center">Invoice</TableHead>
            <TableHead className="tw:w-[56px] tw:text-center">Serial</TableHead>
            <TableHead className="tw:w-[70px] tw:text-center">Scheme</TableHead>
            <TableHead className="tw:w-[90px]">RITC</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="tw:w-[90px] tw:text-right">Qty</TableHead>
            <TableHead className="tw:w-[110px] tw:text-right">Total Value</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item, index) => (
            <TableRow key={item.id ?? index} className="tw:cursor-pointer" data-state={ticked.has(index) ? 'selected' : undefined} onClick={() => tick(index)}>
              <TableCell className="tw:text-center">
                <input type="checkbox" aria-label={`Item ${item.itemSr || index + 1} of invoice ${invoiceSerialOf(item)}`} checked={ticked.has(index)} onChange={() => tick(index)} onClick={(event) => event.stopPropagation()} />
              </TableCell>
              <TableCell className="tw:text-center">{invoiceSerialOf(item)}</TableCell>
              <TableCell className="tw:text-center">{item.itemSr || index + 1}</TableCell>
              <TableCell className="tw:text-center">{schemeCodeOf(item.scheme)}</TableCell>
              <TableCell>{item.ritc}</TableCell>
              <TableCell className="tw:max-w-[300px] tw:truncate" title={item.desc || ''}>{item.desc}</TableCell>
              <TableCell className="tw:text-right">{item.qty} {item.uqc || item.unit}</TableCell>
              <TableCell className="tw:text-right">{valueOf(item)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Modal>
  );
}
