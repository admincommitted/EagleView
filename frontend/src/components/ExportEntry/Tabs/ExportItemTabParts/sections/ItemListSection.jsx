import { Copy, Edit, FileSpreadsheet, FileText, PlusCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/utils';
import { perUnit } from '@/utils/cbicExchange';
import { Button, DataTable, Input, Label } from '@/components/ui';
import { invoiceSerialOf } from '../itemForm';
import FetchByNumber from '../../../../JobEntry/Tabs/FetchByNumber';

// The item list of the Shipping Bill, laid out as the Bill of Entry's item list (Import > Items): a compact list where a
// click on a row opens the item in the form below, a bar of item buttons under it, and a bar of totals. Items are
// changed in the form (Save / Modify), as on the Import screen.

const toNumber = (value) => parseFloat(String(value ?? '').replace(/,/g, '')) || 0;
const schemeCodeOf = (scheme) => String(scheme || '').trim().split(/[\s-]/)[0];
const itemValueOf = (item) => toNumber(item.totalFc || item.total)
  || (toNumber(item.qty) * toNumber(item.price ?? item.rate)) / (toNumber(item.per) || 1);
const lineValue = (item) => {
  const value = itemValueOf(item);
  return value ? value.toFixed(2) : '';
};

const itemColumns = ({ invoices, copyItemRow }) => [
  { key: 'edit', header: 'Edit', align: 'center', width: 30, cell: () => <Edit className="tw:inline tw:size-3.5 tw:text-primary" /> },
  {
    key: 'copy', header: 'Copy', align: 'center', width: 30,
    cell: (item) => (
      <Button variant="ghost" size="icon-sm" title="Copy this item" onClick={(event) => { event.stopPropagation(); copyItemRow(item.id); }}>
        <Copy className="tw:text-primary" />
      </Button>
    ),
  },
  { key: 'invSr', header: 'Inv Sr No', align: 'center', width: 60, cell: (item) => item.invSr || 1 },
  { key: 'invNo', header: 'Inv No', width: 90, cell: (item) => { const invoice = invoices[invoiceSerialOf(item) - 1] || {}; return invoice.no || invoice.invoiceNo || ''; } },
  { key: 'itemSr', header: 'Item Sr No', align: 'center', width: 60, cell: (item, index) => item.itemSr || index + 1 },
  { key: 'desc', header: 'Item Desc', className: 'tw:max-w-[320px] tw:truncate', cell: (item) => <span title={item.desc || ''}>{item.desc || ''}</span> },
  { key: 'ritc', header: 'RITC' },
  { key: 'qty', header: 'Qty', align: 'right' },
  { key: 'unit', header: 'Unit', cell: (item) => item.uqc || item.unit },
  { key: 'price', header: 'Price', align: 'right', cell: (item) => item.price ?? item.rate },
  { key: 'value', header: 'Value', align: 'right', cell: lineValue },
  { key: 'scheme', header: 'Scheme', align: 'center', cell: (item) => schemeCodeOf(item.scheme) },
  { key: 'pmv', header: 'PMV', align: 'right', cell: (item) => item.pmv ?? item.unitPmv ?? '' },
  { key: 'rodtep', header: 'RoDTEP', align: 'center', cell: (item) => String(item.rodtep || '').toUpperCase().slice(0, 1) },
];

// data-nodirty: a click in the list is not a change of the item form
export default function ItemListSection({ ctx }) {
  const { items, exportData, formData, selectedRowId, openItem, gridContainerRef, openItemExcel, addNewItem, duplicateItem } = ctx;
  const invoices = exportData?.invoices || [];
  const invoiceSerial = parseInt(formData.invSr, 10) || 1;
  const invoice = invoices[invoiceSerial - 1] || {};
  const invoiceItems = items.filter((item) => invoiceSerialOf(item) === invoiceSerial);
  const openPosition = items.length > 0 ? (items.findIndex((item) => item.id === selectedRowId) + 1 || 1) : 0;

  // Fetch Item (11-Dec-2026): the number typed beside the button is the item's place in the list ("7"), or
  // invoice / item ("2/5"). The item opens the same way as a click on its row - unsaved typing is asked about.
  const fetchItem = async (typedText) => {
    const typed = String(typedText ?? '').trim();
    if (!items.length) { toast.error('This job has no items yet'); return false; }
    if (!typed) { toast.error('Type the item number first'); return false; }
    const invoiceAndItem = typed.match(/^(\d+)\s*\/\s*(\d+)$/);
    let item;
    if (invoiceAndItem) item = items.find((entry) => invoiceSerialOf(entry) === Number(invoiceAndItem[1]) && parseInt(entry.itemSr, 10) === Number(invoiceAndItem[2]));
    else if (/^\d+$/.test(typed)) item = items[Number(typed) - 1];
    else { toast.error('Type the item number, for example 7 (or 2/5 for invoice 2, item 5)'); return false; }
    if (!item) {
      toast.error(invoiceAndItem ? `Item ${invoiceAndItem[1]}/${invoiceAndItem[2]} is not on this job` : `Item ${Number(typed)} is not on this job - it has ${items.length} item(s)`);
      return false;
    }
    if (item.id === selectedRowId) toast(`Item ${item.itemSr || ''} of invoice ${invoiceSerialOf(item)} is already open`);
    return openItem(item);
  };

  // the totals of the invoice open in the form, as the Import screen's totals bar
  const currency = invoice.currency || '';
  const invoiceValue = toNumber(invoice.value || invoice.invoiceValue);
  const itemsTotal = invoiceItems.reduce((sum, item) => sum + itemValueOf(item), 0);
  const rupeesPerUnit = perUnit(invoice.currency, invoice.exchRate || invoice.exchangeRate, invoice.unitInRs);
  const mismatch = invoiceValue ? Math.round((invoiceValue - itemsTotal) * 100) / 100 : 0;
  const mismatchBad = invoiceValue > 0 && Math.abs(mismatch) >= 0.01;
  const totals = [
    { label: 'Invoice', value: invoice.no || invoice.invoiceNo || '', widthClass: 'tw:md:w-[120px]', title: invoice.date || invoice.invoiceDate ? 'Dated ' + (invoice.date || invoice.invoiceDate) : '' },
    { label: 'Currency', value: currency, widthClass: 'tw:md:w-[50px]' },
    { label: 'Invoice Total', value: invoiceValue ? invoiceValue.toFixed(2) : '', widthClass: 'tw:md:w-[90px]', right: true },
    { label: 'Item Total', value: itemsTotal.toFixed(2), widthClass: 'tw:md:w-[90px]', right: true },
    {
      label: 'Mismatch', value: invoiceValue ? mismatch.toFixed(2) : '', widthClass: 'tw:md:w-[80px]', right: true, tone: invoiceValue ? (mismatchBad ? 'bad' : 'ok') : '',
      title: mismatchBad ? 'Items total must equal the invoice value - fix the items or the invoice value' : 'Invoice total minus item total',
    },
    { label: 'Invoice Value (INR)', value: invoiceValue && rupeesPerUnit ? (invoiceValue * rupeesPerUnit).toFixed(2) : '', widthClass: 'tw:md:w-[100px]', right: true },
    { label: 'Invoice FOB (INR)', value: invoice.invFobInr || '', widthClass: 'tw:md:w-[100px]', right: true },
  ];

  return (
    <div data-nodirty="1">
      <div className="tw:mb-1 tw:flex tw:items-baseline tw:gap-2">
        <h3 className="section-header tw:m-0">Item Details (Invoice {invoiceSerial}: {invoice.no || invoice.invoiceNo || 'N/A'})</h3>
        <span className="tw:text-[11px] tw:font-medium tw:text-muted-foreground">{invoiceItems.length} of {items.length} item(s)</span>
      </div>

      {/* the list has the same line round it as the strips under it (the old panel line is too faint on a white grid) */}
      <div ref={gridContainerRef} className="glass-panel tw:mb-1 tw:h-[160px] tw:flex-none tw:overflow-hidden tw:rounded-sm tw:border tw:border-border">
        <DataTable
          columns={itemColumns({ invoices, copyItemRow: (id) => duplicateItem(id) })}
          rows={items}
          selectedKey={selectedRowId}
          onRowClick={openItem}
          emptyText="No items yet - fill the form below and click Save"
          containerClassName="tw:h-full"
        />
      </div>

      <div className="tw:mb-1 tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-2 tw:py-1.5">
        <FetchByNumber what="Item" openPosition={openPosition} total={items.length} onFetch={fetchItem} gridRef={gridContainerRef}
          hint="Type the item's number in the list (or invoice/item, such as 2/5) and press Fetch Item or Enter - that item opens below" />
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:md:mx-auto">
          <Button onClick={openItemExcel} title="Items from an Excel file: Download Sample, Validate Excel, Read Excel"><FileSpreadsheet /> Read Excel</Button>
          <Button onClick={() => window.dispatchEvent(new Event('export-open-ai-pdf'))}><FileText /> Import PDF (AI)</Button>
        </div>
        <Button onClick={addNewItem}><PlusCircle /> Add Item</Button>
      </div>

      <div className="tw:mb-2 tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-sm tw:border tw:border-border tw:bg-page tw:px-2 tw:py-1.5 tw:font-bold tw:text-head tw:md:gap-4">
        {totals.map(({ label, value, widthClass, right, tone, title }) => {
          const bad = tone === 'bad';
          return (
            <div key={label} className="tw:flex tw:items-center tw:gap-1 tw:whitespace-nowrap">
              <Label className={cn('tw:font-bold', bad && 'tw:font-extrabold tw:text-destructive', tone === 'ok' && 'tw:text-success')}>{label}</Label>
              <Input
                readOnly
                tabIndex={-1}
                value={value}
                title={title || ''}
                className={cn('tw:w-24', widthClass, right && 'tw:text-right', tone === 'ok' && 'tw:text-success', bad && 'tw:border-2 tw:border-destructive tw:bg-destructive/10 tw:font-extrabold tw:text-destructive')}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
