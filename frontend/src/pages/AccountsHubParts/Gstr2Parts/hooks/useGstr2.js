import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { fmtDate } from '../../ui';
import { printReport } from '../../ReportsDeskParts/reportOutput';
import { isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import { FIGURE_KEYS, GRID_COLUMNS, NOT_JSON, SUMMARY_COLUMNS, blankSearch, periodLabel } from '../gstr2Boxes';

const NOTHING_TO_PRINT = 'Search first - there is nothing to print';

/** GSTR 2: the portal's JSON uploaded, the search that compares it with the purchase bills, and the two prints. */
export function useGstr2() {
  const [filters, setFilters] = useState(blankSearch);
  const [result, setResult] = useState(null);
  // the boxes as they stood when the rows on the screen were searched: the prints say what they show
  const [searched, setSearched] = useState(null);
  const [uploads, setUploads] = useState([]);
  const [message, setMessage] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const loadUploads = async () => {
      try {
        setUploads(await accountsApi.gstr2Uploads());
      } catch {
        // the list of uploaded files is only a help; Search says what is wrong
      }
    };
    loadUploads();
  }, []);

  const setBox = (key, value) => setFilters((old) => ({ ...old, [key]: value }));
  const run = async (boxes) => {
    const answer = await accountsApi.gstr2Search(Object.fromEntries(Object.entries(boxes).filter(([, value]) => !isBlank(value))));
    setResult(answer); setSearched(boxes); setUploads(answer.uploads || []);
  };
  const during = async (work) => {
    setMessage(''); setIsBusy(true);
    try { await work(); } catch (error) { setMessage(errorMessage(error)); }
    setIsBusy(false);
  };
  const search = () => during(() => run(filters));
  const clear = () => { setFilters(blankSearch()); setResult(null); setSearched(null); setMessage(''); };

  const upload = (file) => during(async () => {
    if (!file || !/\.json$/i.test(file.name)) throw new Error(NOT_JSON);
    const saved = await accountsApi.gstr2Upload(file);
    // rows on the screen are compared again with the new file
    if (searched) await run(searched);
    else setUploads(await accountsApi.gstr2Uploads());
    setMessage('Saved - ' + saved.documents + ' documents of ' + periodLabel(saved.period) + ' uploaded' + (saved.replaced ? ' in place of the ' + saved.replaced + ' uploaded before' : ''));
  });
  const removeUpload = async (entry) => {
    const name = periodLabel(entry.period);
    if (!(await askConfirm({ title: 'Remove uploaded file', message: 'Remove the ' + entry.documents + ' documents of ' + name + ' (GSTIN ' + entry.gstin + ')? The books are not touched; the file can be uploaded again.', okLabel: 'Remove', tone: 'danger' }))) return;
    await during(async () => {
      await accountsApi.gstr2RemoveUpload({ gstin: entry.gstin, period: entry.period });
      if (searched) await run(searched);
      else setUploads(await accountsApi.gstr2Uploads());
      setMessage('Deleted - the documents of ' + name + ' are removed');
    });
  };

  // what a print says above its table: the boxes of the search that found the rows
  const headOf = () => ({
    period: searched.from || searched.to ? searched.dateKind + ' ' + (searched.from ? 'From ' + fmtDate(searched.from) + ' ' : '') + (searched.to ? 'To ' + fmtDate(searched.to) : '') : 'All dates',
    scope: ['Variance ' + searched.variance, 'Variance Amt ' + searched.varianceAmt, searched.invoiceNo && 'Invoice No ' + searched.invoiceNo, searched.gstNo && 'GST No ' + searched.gstNo].filter(Boolean).join(', '),
  });
  const printGrid = () => {
    if (!result) { setMessage(NOTHING_TO_PRINT); return; }
    printReport({
      title: 'GSTR 2', subtitle: 'GSTR 2 - Comparison with Purchase Invoices', ...headOf(), cols: GRID_COLUMNS, rows: result.rows, totals: result.totals, totalKeys: FIGURE_KEYS,
      note: result.count > result.rows.length ? 'The first ' + result.rows.length + ' of ' + result.count + ' rows are printed; the totals are of all of them.' : '',
    });
  };
  const print = () => {
    if (!result) { setMessage(NOTHING_TO_PRINT); return; }
    printReport({
      title: 'GSTR 2 Summary', subtitle: 'GSTR 2 - Summary of the Comparison', ...headOf(), cols: SUMMARY_COLUMNS, rows: result.summary, totals: { ...result.totals, count: result.count }, totalKeys: ['count', ...FIGURE_KEYS],
      note: 'Matched: the invoice of the supplier and the bill in the books agree. Variance: they differ. Not in Books: filed by the supplier, no bill entered. Not in GSTR 2: a bill in the books the supplier has not filed.',
    });
  };

  return { filters, setBox, result, uploads, message, isBusy, search, clear, upload, removeUpload, printGrid, print };
}
