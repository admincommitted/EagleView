import { ArrowUpDown, Copy, FileText, Pencil, RefreshCw, RotateCcw, Save, X } from 'lucide-react';
import ActionButtonRow from './ActionButtonRow';

export default function InvoiceActionsBar({ ctx }) {
  const {
    selectedId, resetForm, saveInvoice, modifyInvoice, deleteInvoice, deleteAllInvoices, openOtherDetails, duplicateInvoice, arrangeSerials, updateExchangeRate,
  } = ctx;
  const buttons = [
    {
      label: 'Save', icon: Save, group: 'main', onClick: saveInvoice,
      title: selectedId ? 'An invoice is open - Save updates it (as Modify). For a new invoice press Clear first.' : 'Add this invoice',
    },
    { label: 'Modify', icon: Pencil, group: 'main', tone: 'warning', onClick: modifyInvoice, title: 'Put the changes into the invoice open in the form' },
    { label: 'Clear', icon: RotateCcw, onClick: resetForm, title: 'Empty the form for a new invoice' },
    { label: 'Other Details', icon: FileText, onClick: openOtherDetails },
    { label: 'Duplicate Invoice', icon: Copy, tone: 'success', onClick: duplicateInvoice },
    { label: 'Arrange Invoice Serial No', icon: ArrowUpDown, onClick: arrangeSerials },
    { label: 'Update Exchange Rate', icon: RefreshCw, group: 'check', tone: 'warning', onClick: updateExchangeRate },
    { label: 'Delete', icon: X, group: 'danger', onClick: deleteInvoice },
    { label: 'Delete All Invoices', icon: X, group: 'danger', onClick: deleteAllInvoices },
  ];
  return <ActionButtonRow buttons={buttons} className="tw:rounded-md tw:border tw:border-border" />;
}
