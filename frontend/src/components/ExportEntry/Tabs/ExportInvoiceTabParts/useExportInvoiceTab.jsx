import { useExportContext } from '../../ExportContext';
import useInvoiceMasters from './hooks/useInvoiceMasters';
import useInvoiceList from './hooks/useInvoiceList';
import useInvoiceForm from './hooks/useInvoiceForm';
import useInvoiceCharges from './hooks/useInvoiceCharges';
import useInvoiceActions from './hooks/useInvoiceActions';
import useInvoiceExtras from './hooks/useInvoiceExtras';

export default function useExportInvoiceTab() {
  const { exportData, setExportData, items, setItems, setLicenseItems, registerPendingEdits, remapItemRows, invoiceToOpen, setInvoiceToOpen } = useExportContext();
  const masters = useInvoiceMasters();
  const invoiceList = useInvoiceList({ exportData, setExportData, items, setItems, remapItemRows, currencies: masters.currencies });
  const invoiceForm = useInvoiceForm({ exportData, registerPendingEdits, invoiceToOpen, setInvoiceToOpen });
  const charges = useInvoiceCharges({ ...invoiceForm, currencies: masters.currencies });
  const ctx = { exportData, ...masters, ...invoiceList, ...invoiceForm, ...charges };
  const actions = useInvoiceActions(ctx);
  const extras = useInvoiceExtras({ ...ctx, setItems, setLicenseItems });
  return { ...ctx, ...actions, ...extras };
}
