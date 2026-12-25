import { useEffect, useMemo, useState } from 'react';
import { FileDown, Search, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, DataTable, DateInput, Field, FileButton, Input, Modal, NumberInput, SelectBox } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { copyRowsOf } from '@/utils/invoiceCopyRules';
import { exportEntryApi } from '../../../exportEntryApi';
import { invoiceNoOf } from '../invoiceRules';

const YES_NO = [{ value: 'N', label: 'N - No' }, { value: 'Y', label: 'Y - Yes' }];
const JOB_LIST_LIMIT = 2000;
const JOBS_SHOWN = 60;
const showDate = (value) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : (value || '');
};
const answerOf = async (request) => {
  try {
    return await request;
  } catch (error) {
    if (error.response?.data !== undefined) return error.response.data;
    throw error;
  }
};

// iCAFFE's "Select Item to Delete" of the invoice form: the invoices of the job with a tick each
function DeleteInvoicesWindow({ ctx }) {
  const { invoices, deleteInvoices, closeExtraWindow } = ctx;
  const [ticked, setTicked] = useState([]);
  const selection = {
    keys: ticked,
    onToggle: (id) => setTicked((previous) => (previous.includes(id) ? previous.filter((other) => other !== id) : [...previous, id])),
    onToggleAll: () => setTicked((previous) => (previous.length === invoices.length ? [] : invoices.map((invoice) => invoice.id))),
  };
  const columns = [
    { key: 'serial', header: 'Inv Sr No', width: 80, align: 'center', cell: (invoice, index) => index + 1 },
    { key: 'no', header: 'Invoice No', className: 'tw:font-semibold', cell: (invoice) => invoiceNoOf(invoice) },
    { key: 'date', header: 'Invoice Date', width: 110, cell: (invoice) => showDate(invoice.date || invoice.invoiceDate) },
    { key: 'value', header: 'Invoice Value', align: 'right', cell: (invoice) => `${invoice.value || invoice.invoiceValue || ''} ${invoice.currency || ''}` },
  ];
  return (
    <Modal
      open title="Select Invoice to Delete" width={620} closeOnOutside={false} onClose={closeExtraWindow}
      footer={(
        <>
          <span className="tw:mr-auto tw:text-[11px] tw:text-muted-foreground">{ticked.length} of {invoices.length} selected</span>
          <Button onClick={closeExtraWindow}>Cancel</Button>
          <Button variant="destructive" onClick={() => deleteInvoices(ticked)}>Delete</Button>
        </>
      )}
    >
      <DataTable columns={columns} rows={invoices} rowKey="id" selection={selection} emptyText="This job has no invoice."
        containerClassName="tw:max-h-[50vh] tw:rounded-sm tw:border tw:border-border" />
    </Modal>
  );
}

const jobText = (job) => [job.jobNo, job.shipperName || job.exporter, job.consigneeName || job.consignee, job.sbNo || job.sbNumber].map((part) => String(part || '').toLowerCase()).join(' | ');

// iCAFFE's "Copy Invoice From Other Job": find the job, tick its invoices, give each copy its own Invoice No, Date
// and Value, and say whether the items (and their e-Sanchit documents and licences) come along
function CopyInvoiceWindow({ ctx }) {
  const { exportData, copyFromJob, closeExtraWindow } = ctx;
  const [jobs, setJobs] = useState(null); // null while the job list is being read
  const [query, setQuery] = useState('');
  const [job, setJob] = useState(null);
  const [rows, setRows] = useState([]);
  const [picked, setPicked] = useState([]);
  const [withItems, setWithItems] = useState('N');
  const [withDocs, setWithDocs] = useState('N');
  const [withLicences, setWithLicences] = useState('N');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    answerOf(exportEntryApi.exportJobList(JOB_LIST_LIMIT))
      .then((answer) => { if (isCurrent) setJobs(Array.isArray(answer?.data) ? answer.data.filter((other) => other.id !== exportData?.id) : []); })
      .catch((error) => { if (isCurrent) { setJobs([]); toast.error(`Job list: ${errorMessage(error)}`); } });
    return () => { isCurrent = false; };
  }, [exportData?.id]);

  const found = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    const list = jobs || [];
    return (wanted ? list.filter((other) => jobText(other).includes(wanted)) : list).slice(0, JOBS_SHOWN);
  }, [jobs, query]);

  const openJob = async (listed) => {
    setBusy(true);
    try {
      const answer = await answerOf(exportEntryApi.exportJobById(listed.id));
      if (!answer?.success || !answer.data) {
        toast.error(answer?.error || 'The job could not be read');
        return;
      }
      const invoiceRows = copyRowsOf(answer.data);
      if (!invoiceRows.length) {
        toast.error(`Job ${listed.jobNo || ''} has no invoice`);
        return;
      }
      setJob(answer.data);
      setRows(invoiceRows);
      setPicked([]);
    } catch (error) {
      toast.error(`Could not read the job: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const setCell = (key, name, value) => setRows((previous) => previous.map((row) => (row.key === key ? { ...row, [name]: value } : row)));
  // the e-Sanchit documents and the licences are the items': without the items there is nothing to bring
  const changeWithItems = (answer) => {
    setWithItems(answer);
    if (answer !== 'Y') {
      setWithDocs('N');
      setWithLicences('N');
    }
  };
  const selection = {
    keys: picked,
    onToggle: (key) => setPicked((previous) => (previous.includes(key) ? previous.filter((other) => other !== key) : [...previous, key])),
    onToggleAll: () => setPicked((previous) => (previous.length === rows.length ? [] : rows.map((row) => row.key))),
  };

  const jobColumns = [
    { key: 'jobNo', header: 'Job No', className: 'tw:font-semibold tw:text-primary', cell: (listed) => listed.jobNo },
    { key: 'jobDate', header: 'Job Date', width: 100, cell: (listed) => showDate(listed.jobDate || listed.createdAt) },
    { key: 'exporter', header: 'Exporter', className: 'tw:max-w-[240px] tw:truncate', cell: (listed) => listed.shipperName || listed.exporter || '' },
    { key: 'consignee', header: 'Consignee', className: 'tw:max-w-[220px] tw:truncate', cell: (listed) => listed.consigneeName || listed.consignee || '' },
    { key: 'sbNo', header: 'SB Number', width: 100, cell: (listed) => listed.sbNo || listed.sbNumber || '' },
  ];
  const invoiceColumns = [
    { key: 'serial', header: 'Inv Sr No', width: 70, align: 'center', cell: (row) => row.serial },
    { key: 'oldNo', header: 'Inv No Old', cell: (row) => <span title={`Dated ${showDate(row.oldDate)}`}>{row.oldNo}</span> },
    {
      key: 'no', header: 'Inv No *', width: 150,
      cell: (row) => <Input data-allow-text="" maxLength={17} placeholder="NEW INVOICE NO" value={row.no} onChange={(event) => setCell(row.key, 'no', event.target.value.toUpperCase())} />,
    },
    { key: 'date', header: 'Inv Date *', width: 130, cell: (row) => <DateInput value={row.date} onValueChange={(date) => setCell(row.key, 'date', date)} /> },
    { key: 'value', header: 'Inv Value *', width: 120, cell: (row) => <NumberInput align="right" value={row.value} onValueChange={(value) => setCell(row.key, 'value', value)} /> },
    { key: 'currency', header: 'Curr', width: 54, cell: (row) => row.currency },
    { key: 'buyer', header: 'Buyer', className: 'tw:max-w-[180px] tw:truncate', cell: (row) => row.buyer },
    { key: 'itemCount', header: 'Items', width: 54, align: 'center', cell: (row) => row.itemCount },
  ];

  return (
    <Modal
      open title="Copy Invoice From Other Job" width={1060} closeOnOutside={false} focusFirst={false} onClose={closeExtraWindow}
      description={job ? `Below invoices of job ${job.jobNo || ''} copy to ${exportData?.jobNo || 'this job'}` : 'Find the job the invoice is in, then click it'}
      footer={job ? (
        <>
          <Button className="tw:mr-auto" onClick={() => setJob(null)}>Back to the jobs</Button>
          <Button onClick={closeExtraWindow}>Cancel</Button>
          <Button variant="success" onClick={() => copyFromJob({ job, rows, pickedKeys: picked, withItems: withItems === 'Y', withDocs: withDocs === 'Y', withLicences: withLicences === 'Y' })}>Copy Invoice</Button>
        </>
      ) : <Button onClick={closeExtraWindow}>Cancel</Button>}
    >
      {!job && (
        <>
          <Field label="Find" labelWidth="60px">
            <Input data-allow-text="" autoFocus placeholder="JOB NO, EXPORTER, CONSIGNEE OR SB NUMBER" value={query} onChange={(event) => setQuery(event.target.value)} />
            <Search className="tw:size-4 tw:flex-none tw:text-muted-foreground" />
          </Field>
          <DataTable columns={jobColumns} rows={found} rowKey="id" onRowClick={busy ? undefined : openJob}
            emptyText={jobs === null ? 'Reading the job list...' : 'No job found.'} containerClassName="tw:max-h-[52vh] tw:rounded-sm tw:border tw:border-border" />
          {jobs !== null && (jobs.length > found.length) && !query.trim() && (
            <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">The newest {found.length} jobs are shown - type to find another.</p>
          )}
        </>
      )}
      {job && (
        <>
          <DataTable columns={invoiceColumns} rows={rows} rowKey="key" selection={selection} containerClassName="tw:max-h-[44vh] tw:rounded-sm tw:border tw:border-border" />
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-1.5">
            <Field label="All Items [Y/N]" labelWidth="110px" className="tw:w-auto">
              <SelectBox className="tw:w-[100px]" options={YES_NO} value={withItems} onValueChange={changeWithItems} />
            </Field>
            <Field label="E-Sanchit [Y/N]" labelWidth="110px" className="tw:w-auto">
              <SelectBox className="tw:w-[100px]" options={YES_NO} value={withDocs} disabled={withItems !== 'Y'} onValueChange={setWithDocs} />
            </Field>
            <Field label="License [Y/N]" labelWidth="100px" className="tw:w-auto">
              <SelectBox className="tw:w-[100px]" options={YES_NO} value={withLicences} disabled={withItems !== 'Y'} onValueChange={setWithLicences} />
            </Field>
            <span className="tw:text-[11px] tw:text-muted-foreground">Tick the invoices and give each its new Invoice No, Date and Value. The exchange rate is taken from the Currency master.</span>
          </div>
        </>
      )}
    </Modal>
  );
}

// iCAFFE's "Read Excel" for invoices. The sheet is this screen's own sample: one line for an invoice
function InvoiceExcelWindow({ ctx }) {
  const { downloadInvoiceSample, readInvoiceExcel, excelResult, closeExtraWindow } = ctx;
  return (
    <Modal
      open title="Invoice Excel" width={640} closeOnOutside={false} onClose={closeExtraWindow}
      description="Every line of the sheet is an invoice. It is checked as an invoice typed in the form; a line that fails is not taken and is listed here."
      footer={<Button onClick={closeExtraWindow}>Close</Button>}
    >
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <Button onClick={downloadInvoiceSample}><FileDown /> Download Sample</Button>
        <FileButton variant="success" accept=".xlsx,.xls" onFiles={readInvoiceExcel}><Upload /> Read Excel</FileButton>
      </div>
      {excelResult && (
        <div className="tw:rounded-sm tw:border tw:border-border tw:px-2 tw:py-1.5 tw:text-[12px]">
          <div className="tw:font-semibold">{excelResult.file}: {excelResult.added.length} invoice(s) read{excelResult.added.length ? ` - ${excelResult.added.join(', ')}` : ''}</div>
          {excelResult.skippedCount > 0 && (
            <ul role="alert" className="tw:m-0 tw:mt-1 tw:list-none tw:p-0 tw:text-destructive">
              {excelResult.skipped.map((line) => <li key={line}>{line}</li>)}
              {excelResult.skippedCount > excelResult.skipped.length && <li>... and {excelResult.skippedCount - excelResult.skipped.length} more</li>}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}

/** The windows of Delete Multiple Invoice, Copy Invoice from other job and Read Excel; each is mounted while open. */
export default function InvoiceExtraWindows({ ctx }) {
  if (ctx.extraWindow === 'delete') return <DeleteInvoicesWindow ctx={ctx} />;
  if (ctx.extraWindow === 'copy') return <CopyInvoiceWindow ctx={ctx} />;
  if (ctx.extraWindow === 'excel') return <InvoiceExcelWindow ctx={ctx} />;
  return null;
}
