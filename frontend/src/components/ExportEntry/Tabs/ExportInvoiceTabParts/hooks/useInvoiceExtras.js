import { useState } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { withItemLists } from '@/utils/asList';
import { toNotation, unitsOf } from '@/utils/cbicExchange';
import { copiedInvoices, copyProblem, INVOICE_SHEET_COLUMNS, INVOICE_SHEET_SAMPLE, invoiceSheetRows } from '@/utils/invoiceCopyRules';
import { currencyByCode } from '@/utils/nameAndCode';
import { toIsoDate } from '../../Schemes/schemeUtils';
import { ADD_FLAG_OF_CONTRACT, EMPTY_INVOICE_FORM, buildInvoice, checkInvoice, invoiceNoOf, nextInvoiceId } from '../invoiceRules';
import { withChargesWorkedOut } from './useInvoiceCharges';

const MAX_SKIPPED_SHOWN = 12;

// Three buttons iCAFFE has on its invoice form: Delete Multiple Invoice, Copy Invoice from other job and Read Excel.
// Each opens a window (extraWindow says which); the invoices they add go through the same checks and the same
// working-out of charges and FOB as an invoice typed in the form.
export default function useInvoiceExtras(ctx) {
  const { exportData, invoices, setInvoices, repriceItems, askDelete, setItems, setLicenseItems, currencies, selectedId, resetForm } = ctx;
  const [extraWindow, setExtraWindow] = useState('');
  const [excelResult, setExcelResult] = useState(null);
  const closeExtraWindow = () => setExtraWindow('');

  // the rate of the Currency master as it is today, which a newly typed invoice would get; a Non-std rate and a
  // currency the master does not have are left as they came
  const withMasterRate = (invoice) => {
    if (invoice.nonStandardCurr === 'Y') return invoice;
    const master = currencyByCode(currencies, String(invoice.currency || '').toUpperCase());
    if (!master) return invoice;
    const notation = toNotation(master.currencyCode, master.exportRate);
    return { ...invoice, exchRate: notation.rate, exchangeRate: notation.rate, unitInRs: notation.unitInRs };
  };

  const deleteInvoices = async (ids) => {
    if (!ids.length) {
      toast.error('Please select Invoice to delete');
      return;
    }
    const label = ids.length === invoices.length ? `all ${ids.length} invoice(s)` : `the ${ids.length} selected invoice(s)`;
    if (!(await askDelete(ids, label))) return;
    if (ids.includes(selectedId)) resetForm();
    closeExtraWindow();
    toast.success(`${ids.length} invoice(s) deleted`);
  };

  // job: the other job as the server gives it; rows / pickedKeys: the list of the window with the boxes filled
  const copyFromJob = ({ job, rows, pickedKeys, withItems, withDocs, withLicences }) => {
    const problem = copyProblem(rows, pickedKeys, invoices);
    if (problem) {
      toast.error(problem);
      return;
    }
    let nextId = Date.now();
    const newId = () => { nextId += 1; return nextId; };
    const source = { ...job, invoices: (job.invoices || []).map((invoice) => ({ ...invoice, items: (invoice.items || []).map((item) => withItemLists(item)) })) };
    const copies = copiedInvoices({
      job: source, rows, pickedKeys, firstSerial: invoices.length + 1, firstInvoiceId: nextInvoiceId(invoices), newItemId: newId,
      withItems, withDocs: withItems && withDocs, withLicences: withItems && withLicences,
    });
    const added = copies.invoices.map((invoice) => {
      const asTyped = { ...invoice, exchRate: invoice.exchRate || invoice.exchangeRate || '', buyer: invoice.buyer || invoice.buyerName || '' };
      const worked = withChargesWorkedOut(withMasterRate(asTyped), currencies);
      return { ...worked, exchangeRate: worked.exchRate };
    });
    const next = [...invoices, ...added];
    setInvoices(next);
    if (copies.items.length) setItems((previous) => [...(previous || []), ...copies.items]);
    if (copies.licenceRows.length) setLicenseItems((previous) => [...(previous || []), ...copies.licenceRows.map((row) => ({ ...row, id: `L${row.itemId}-${newId().toString(36)}` }))]);
    repriceItems(next);
    closeExtraWindow();
    const withWhat = copies.items.length ? ` with ${copies.items.length} item(s)` : '';
    toast.success(`${added.length} invoice(s) copied from job ${job.jobNo || ''}${withWhat} - check them and save the job`, { duration: 7000 });
  };

  const downloadInvoiceSample = () => {
    const sheet = XLSX.utils.aoa_to_sheet([INVOICE_SHEET_COLUMNS.map(([heading]) => heading), INVOICE_SHEET_SAMPLE]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Invoice');
    XLSX.writeFile(book, 'Invoice_Sample.xlsx');
  };

  // a rate given in the sheet is kept: when it is not the Currency master's rate the invoice is Non-std, as it
  // would be had the operator typed that rate; with no rate in the sheet the master's rate is taken
  const withSheetRate = (formData) => {
    const currency = String(formData.currency || '').toUpperCase();
    const master = currencyByCode(currencies, currency);
    const masterRate = master ? toNotation(master.currencyCode, master.exportRate) : null;
    if (!formData.exchRate) return masterRate ? { ...formData, exchRate: masterRate.rate, unitInRs: masterRate.unitInRs, nonStandardCurr: 'N' } : formData;
    const isMasterRate = masterRate && Number(formData.exchRate) === Number(masterRate.rate);
    return { ...formData, unitInRs: unitsOf(currency), nonStandardCurr: isMasterRate ? 'N' : 'Y' };
  };

  const readInvoiceExcel = async ([file]) => {
    if (!file) return;
    try {
      const book = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
      const sheetRows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { defval: '' });
      const added = [];
      const skipped = [];
      invoiceSheetRows(sheetRows, toIsoDate).forEach((row) => {
        if (row.problem) {
          skipped.push(`Row ${row.rowNo}: ${row.problem}`);
          return;
        }
        const formData = withChargesWorkedOut({ ...withSheetRate({ ...EMPTY_INVOICE_FORM, ...row.formData }), contractType: row.natureOfContract }, currencies);
        const state = {
          formData, natureOfContract: row.natureOfContract, addFreightInsurance: ADD_FLAG_OF_CONTRACT[row.natureOfContract], igstBasedOn: row.igstBasedOn,
          consigneeSame: row.consigneeSame, thirdPartyDetails: 'N', buyerDetails: row.buyerDetails, exportData,
        };
        const soFar = [...invoices, ...added];
        const { errors } = checkInvoice({ ...state, invoices: soFar, selectedId: null });
        if (errors.length) {
          skipped.push(`Row ${row.rowNo}${formData.no ? ` (${formData.no})` : ''}: ${errors[0]}`);
          return;
        }
        added.push(buildInvoice({ id: nextInvoiceId(soFar) }, state));
      });
      if (added.length) {
        const next = [...invoices, ...added];
        setInvoices(next);
        repriceItems(next);
      }
      setExcelResult({ file: file.name, added: added.map((invoice) => invoiceNoOf(invoice)), skipped: skipped.slice(0, MAX_SKIPPED_SHOWN), skippedCount: skipped.length });
      if (added.length) toast.success(`${added.length} invoice(s) read from ${file.name}${skipped.length ? `; ${skipped.length} row(s) not taken` : ''}`);
      else toast.error(skipped.length ? `No invoice read - ${skipped.length} row(s) not taken` : 'The sheet has no invoice rows');
    } catch (error) {
      toast.error(`Could not read the Excel file: ${error.message}`);
    }
  };

  const openExtraWindow = (name) => {
    if (name === 'excel') setExcelResult(null);
    setExtraWindow(name);
  };

  return { extraWindow, openExtraWindow, closeExtraWindow, deleteInvoices, copyFromJob, downloadInvoiceSample, readInvoiceExcel, excelResult };
}
