import { useRef } from 'react';
import { Edit, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, DataTable } from '@/components/ui';
import { invoiceNoOf } from '../invoiceRules';
import FetchByNumber from '../../../../JobEntry/Tabs/FetchByNumber';

const showDate = (value) => {
  const parts = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(value || '').trim());
  if (!parts) return String(value || '').trim();
  const date = new Date(+parts[1], +parts[2] - 1, +parts[3]);
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
};

const showRupees = (value) => (value ? Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

// data-nodirty: a click in the list is not a change of the invoice form
export default function InvoiceListSection({ ctx }) {
  const { invoices, selectedId, openInvoice, deleteListedInvoice } = ctx;
  const gridRef = useRef(null);
  const openPosition = invoices.length > 0 ? (invoices.findIndex((invoice) => invoice.id === selectedId) + 1 || 1) : 0;

  // Fetch Invoice (11-Dec-2026): the number typed beside the button is the invoice's Sr No in the list. The invoice
  // opens the same way as a click on its row - unsaved typing is asked about.
  const fetchInvoice = async (typedText) => {
    const typed = String(typedText ?? '').trim();
    if (!invoices.length) { toast.error('This job has no invoices yet'); return false; }
    if (!typed) { toast.error('Type the invoice Sr No first'); return false; }
    if (!/^\d+$/.test(typed)) { toast.error('Type the invoice Sr No, for example 2'); return false; }
    const invoice = invoices[Number(typed) - 1];
    if (!invoice) { toast.error(`Invoice Sr No ${Number(typed)} is not on this job - it has ${invoices.length} invoice(s)`); return false; }
    if (invoice.id === selectedId) toast(`Invoice Sr No ${Number(typed)} is already open`);
    return openInvoice(invoice);
  };

  const columns = [
    {
      key: 'actions', header: 'Actions', align: 'center', width: 60,
      cell: (invoice, index) => (
        <span className="tw:inline-flex tw:items-center tw:gap-2">
          <Edit className="tw:size-3.5 tw:text-foreground" />
          <Button variant="ghost" size="icon-sm" title="Delete this invoice" aria-label="Delete this invoice" className="tw:text-destructive"
            onClick={(event) => { event.stopPropagation(); deleteListedInvoice(invoice, index); }}>
            <Trash2 />
          </Button>
        </span>
      ),
    },
    { key: 'serial', header: 'Inv Sr No.', cell: (invoice, index) => index + 1 },
    { key: 'no', header: 'Invoice No.', cell: invoiceNoOf },
    { key: 'date', header: 'Invoice Date', cell: (invoice) => showDate(invoice.date || invoice.invoiceDate) },
    { key: 'currency', header: 'Curr' },
    { key: 'value', header: 'Invoice Value', cell: (invoice) => invoice.value || invoice.invoiceValue },
    { key: 'invFobInr', header: 'FOB (INR)', align: 'right', cell: (invoice) => showRupees(invoice.invFobInr) },
    { key: 'contract', header: 'Nature of Contract', cell: (invoice) => invoice.contractType || invoice.natureOfContract },
    { key: 'buyer', header: 'Buyer Name', cell: (invoice) => invoice.buyer || invoice.buyerName },
  ];

  return (
    <div ref={gridRef} className="glass-panel tw:mb-0 tw:flex-none tw:p-1.5" data-nodirty="1">
      <DataTable
        columns={columns}
        rows={invoices}
        selectedKey={selectedId}
        onRowClick={openInvoice}
        rowTitle="Click to open this invoice"
        emptyText="No invoice yet - fill Invoice Details below and click Save"
        containerClassName="tw:h-[120px] tw:rounded-sm tw:border tw:border-border"
      />
      {/* under the list, as on the Items tab */}
      <div className="tw:mt-1.5 tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-2 tw:py-1.5">
        <FetchByNumber what="Invoice" openPosition={openPosition} total={invoices.length} onFetch={fetchInvoice} gridRef={gridRef}
          hint="Type the invoice's Sr No and press Fetch Invoice or Enter - that invoice opens below" />
      </div>
    </div>
  );
}
