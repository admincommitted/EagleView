import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, ComboInput, DataTable, Field, Input, NumberInput } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import { TotalsBar } from './POItemsTable';
import { blankItem, itemsTotals, lineAmounts, poItemProblem, rupees, ukDate } from './purchaseFormat';

const MIN_SEARCH_LENGTH = 2;
// item name | quantity | unit price | GST % | GST amount | line total | buttons - on one line from lg (the number
// boxes about half a normal field), 3 per line on a tablet, 2 on a phone
const ENTRY_LINE =
  'tw:grid tw:grid-cols-2 tw:items-start tw:gap-x-3 tw:gap-y-1.5 tw:sm:grid-cols-3 tw:lg:grid-cols-[minmax(0,3.5fr)_repeat(5,minmax(0,1fr))_auto]';
const serverFiltered = () => true;

/** The item being typed in the entry line; editAt is the index of the line it replaces (-1 = a new line). */
export const newItemDraft = () => ({ item: blankItem(), editAt: -1 });

const capitalised = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function SuggestionOption({ suggestion }) {
  return (
    <span className="tw:flex tw:min-w-0 tw:flex-col">
      <b className="tw:text-foreground">{suggestion.itemName}</b>
      <span className="tw:text-[11px] tw:text-muted-foreground">
        Last: ₹{suggestion.unitPrice} | GST: {suggestion.gstRate}% | {ukDate(suggestion.lastPurchased)} ({suggestion.poNumber})
      </span>
    </span>
  );
}

function itemColumns({ editAt, onEdit, onRemove }) {
  return [
    { key: 'srNo', header: 'Sr. No.', align: 'center', width: 50, className: 'tw:font-bold tw:text-muted-foreground', cell: (item, index) => index + 1 },
    { key: 'itemName', header: 'Item Name', className: 'tw:min-w-[200px] tw:whitespace-normal tw:font-semibold' },
    { key: 'quantity', header: 'Quantity', align: 'right' },
    { key: 'unitPrice', header: 'Unit Price (₹)', align: 'right', cell: (item) => rupees(item.unitPrice) },
    { key: 'gstRate', header: 'GST Rate (%)', align: 'right', cell: (item) => `${Number(item.gstRate) || 0}%` },
    { key: 'gst', header: 'GST Amt', align: 'right', cell: (item) => rupees(lineAmounts(item).gst) },
    { key: 'total', header: 'Total', align: 'right', className: 'tw:font-bold tw:text-primary', cell: (item) => rupees(lineAmounts(item).total) },
    {
      key: 'actions', header: 'Actions', align: 'center', className: 'tw:whitespace-nowrap',
      cell: (item, index) => (
        <div className="tw:flex tw:flex-nowrap tw:justify-center tw:gap-1">
          <Button size="sm" title={`Edit item ${index + 1} in the entry line`} disabled={editAt === index} onClick={() => onEdit(index)}><Pencil /> Edit</Button>
          <Button size="sm" variant="destructive" title={`Remove item ${index + 1}`} onClick={() => onRemove(index)}><Trash2 /> Remove</Button>
        </div>
      ),
    },
  ];
}

/**
 * The items of a new PO: an entry line (a typed item name offers the earlier purchases of that item) that adds or
 * updates a line of the table under it, then the GST and grand totals.
 */
export default function POItemsEditor({ items, onItemsChange, draft, onDraftChange }) {
  const [suggestions, setSuggestions] = useState([]);
  const itemNameBox = useRef(null);
  const { item, editAt } = draft;
  const editing = editAt >= 0;

  const searchHistory = async (query) => {
    if (!query || query.length < MIN_SEARCH_LENGTH) { setSuggestions([]); return; }
    try {
      setSuggestions(await purchaseApi.itemHistory(query));
    } catch (error) {
      console.error(errorMessage(error));
    }
  };

  const changeItem = (changes) => onDraftChange({ ...draft, item: { ...item, ...changes } });
  const typeItemName = (itemName) => { changeItem({ itemName }); searchHistory(itemName); };
  const applySuggestion = (suggestion) => {
    changeItem({ itemName: suggestion.itemName, unitPrice: suggestion.unitPrice, gstRate: suggestion.gstRate });
    setSuggestions([]);
  };

  // after the entry line has been re-drawn, so the box searches for its new text
  const focusItemName = () => setTimeout(() => itemNameBox.current?.focus(), 0);
  const clearLine = () => { onDraftChange(newItemDraft()); setSuggestions([]); };
  const saveLine = () => {
    const problem = poItemProblem(item);
    if (problem) { toast.error(capitalised(problem)); return; }
    onItemsChange(editing ? items.map((line, index) => (index === editAt ? item : line)) : [...items, item]);
    clearLine();
    focusItemName();
  };
  // Enter in a box of the entry line adds the line instead of sending the whole PO (a picked suggestion stops it first)
  const saveOnEnter = (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.target.tagName !== 'INPUT') return;
    event.preventDefault();
    saveLine();
  };

  const editLine = (index) => { onDraftChange({ item: { ...items[index] }, editAt: index }); focusItemName(); };
  const removeLine = (index) => {
    onItemsChange(items.filter((_, itemIndex) => itemIndex !== index));
    if (editAt === index) clearLine();
    else if (editAt > index) onDraftChange({ ...draft, editAt: editAt - 1 });
  };

  const lineTotals = lineAmounts(item);
  const totals = itemsTotals(items);

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
      {/* the entry line is one line on a wide screen: the item name wider, the 5 number boxes narrow, then the buttons */}
      <div onKeyDown={saveOnEnter}>
        <div className={ENTRY_LINE}>
          <Field label="Item Name" required className="tw:col-span-2 tw:sm:col-span-3 tw:lg:col-span-1">
            <ComboInput
              ref={itemNameBox}
              placeholder="Type 2+ letters for earlier purchases..."
              value={item.itemName}
              options={suggestions}
              filter={serverFiltered}
              getValue={(suggestion) => suggestion.itemName}
              renderOption={(suggestion) => <SuggestionOption suggestion={suggestion} />}
              onValueChange={typeItemName}
              onSelect={applySuggestion}
              onFocus={() => searchHistory(item.itemName)}
            />
          </Field>
          <Field label="Quantity" required>
            <NumberInput align="right" value={item.quantity} onValueChange={(quantity) => changeItem({ quantity })} />
          </Field>
          <Field label="Unit Price (₹)" required>
            <NumberInput align="right" value={item.unitPrice} onValueChange={(unitPrice) => changeItem({ unitPrice })} />
          </Field>
          <Field label="GST Rate (%)" required>
            <NumberInput align="right" placeholder="%" value={item.gstRate} onValueChange={(gstRate) => changeItem({ gstRate })} />
          </Field>
          <Field label="GST Amt"><Input readOnly tabIndex={-1} className="tw:text-right" value={rupees(lineTotals.gst)} /></Field>
          <Field label="Line Total"><Input readOnly tabIndex={-1} className="tw:text-right tw:font-bold" value={rupees(lineTotals.total)} /></Field>
          <div className="tw:col-span-2 tw:flex tw:min-w-0 tw:flex-nowrap tw:items-end tw:gap-2 tw:pt-2 tw:sm:col-span-3 tw:lg:col-span-1">
            <Button variant="default" title={editing ? `Save the changes to item ${editAt + 1}` : 'Add this item to the PO'} onClick={saveLine}>
              <Plus /> {editing ? 'Update Item' : 'Add Item'}
            </Button>
            {(editing || item.itemName) && (
              <Button title={editing ? 'Stop editing - the item stays as it was' : 'Clear the entry line'} onClick={clearLine}>
                <X /> {editing ? 'Cancel Edit' : 'Clear'}
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="tw:min-w-0">
        <DataTable
          columns={itemColumns({ editAt, onEdit: editLine, onRemove: removeLine })}
          rows={items}
          rowKey={(line, index) => index}
          selectedKey={editing ? editAt : undefined}
          onRowDoubleClick={(line, index) => editLine(index)}
          stickyHeader={false}
          emptyText="No items yet - fill the entry line above and press Add Item"
          className="tw:text-entry"
        />
        <TotalsBar totals={[{ label: 'GST:', value: rupees(totals.gst) }, { label: 'Grand Total:', value: rupees(totals.total) }]} />
      </div>
    </div>
  );
}
