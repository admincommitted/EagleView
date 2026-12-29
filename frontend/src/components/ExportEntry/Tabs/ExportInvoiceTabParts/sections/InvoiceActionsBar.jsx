import { ArrowUpDown, Copy, Files, FileSpreadsheet, FileText, Pencil, RefreshCw, RotateCcw, Save, X } from 'lucide-react';
import toast from 'react-hot-toast';
import ActionButtonRow from './ActionButtonRow';

export default function InvoiceActionsBar({ ctx }) {
  const {
    selectedId, resetForm, saveInvoice, modifyInvoice, deleteInvoice, openOtherDetails, duplicateInvoice, arrangeSerials, updateExchangeRate, openExtraWindow, invoices,
  } = ctx;
  // Delete Multiple Invoice takes the place of Delete All Invoices: its window ticks all of them in one click
  const openDeleteWindow = () => {
    if (invoices.length) openExtraWindow('delete');
    else toast.error('No invoice to delete');
  };
  const buttons = [
    {
      label: 'Save', icon: Save, group: 'main', onClick: saveInvoice,
      title: selectedId ? 'An invoice is open - Save updates it (as Modify). For a new invoice press Clear first.' : 'Add this invoice',
    },
    { label: 'Modify', icon: Pencil, group: 'main', tone: 'warning', onClick: modifyInvoice, title: 'Put the changes into the invoice open in the form' },
    { label: 'Clear', icon: RotateCcw, onClick: resetForm, title: 'Empty the form for a new invoice' },
    { label: 'Other Details', icon: FileText, onClick: openOtherDetails },
    { label: 'Duplicate Invoice', icon: Copy, tone: 'success', onClick: duplicateInvoice },
    { label: 'Copy Invoice from other job', icon: Files, tone: 'success', onClick: () => openExtraWindow('copy'), title: 'Copy invoices (and their items) of another job into this one' },
    { label: 'Read Excel', icon: FileSpreadsheet, tone: 'success', onClick: () => openExtraWindow('excel'), title: 'Read invoices from an Excel sheet (Download Sample gives the sheet)' },
    { label: 'Arrange Invoice Serial No', icon: ArrowUpDown, onClick: arrangeSerials },
    { label: 'Update Exchange Rate', icon: RefreshCw, group: 'check', tone: 'warning', onClick: updateExchangeRate },
    { label: 'Delete', icon: X, group: 'danger', onClick: deleteInvoice },
    { label: 'Delete Multiple Invoice', icon: X, group: 'danger', onClick: openDeleteWindow, title: 'Tick the invoices to delete' },
  ];
  return <ActionButtonRow buttons={buttons} className="tw:rounded-md tw:border tw:border-border" />;
}
