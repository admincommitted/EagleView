import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { Download, FileText, PlusCircle, RefreshCw, Save, Search, Settings, Upload, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadBlob } from '@/lib/download';
import { errorMessage } from '@/services/axiosInstance';
import { NOTIFICATION_FLAGS, dutyLineProblem, dutyText, flagWord, sidesOfFlag, withFlag } from '@/utils/dutyFlags';
import { Button, Card, CardContent, CardHeader, CardTitle, DataTable, FileButton, Input, Separator } from '@/components/ui';
import switchRow, { askDelete } from './switchRow';
import { masterRecordsApi, mastersFormApi } from './masterKit/masterRecordsApi';
import { CheckField, DateField, NumberField, SelectField, TextField } from './masterKit/masterFields';

const EMPTY_HEADER = { id: '', notifNo: '', type: 'CUSTOM', effectiveDate: '', isActive: true };
// Effective Duty and Additional Duty (CVD) each have a flag, a rate %, an amount per unit and its unit, as on iCAFFE
const EMPTY_DETAIL = {
  serialNo: '', tariffHead: '', specificSeries: '', dutyRate: 0, itemDescription: '', conditionNo: '', effectiveDate: '',
  dutyFlag: 'ADVALOREM', dutyAmount: '', dutyUqc: '', cvdFlag: 'BLANK', cvdRate: '', cvdAmount: '', cvdUqc: '',
  subType: '', isConditional: false, countryFlag: false,
};
const DUTY_NAMES = { flag: 'dutyFlag', rate: 'dutyRate', amount: 'dutyAmount', uqc: 'dutyUqc' };
const CVD_NAMES = { flag: 'cvdFlag', rate: 'cvdRate', amount: 'cvdAmount', uqc: 'cvdUqc' };
const lineOf = (row, names) => ({ flag: row[names.flag], rate: row[names.rate], amount: row[names.amount], uqc: row[names.uqc] });
// iCAFFE's Sub Type list of a serial
const SUB_TYPES = [
  { value: 'C', label: 'CUSTOMS' },
  { value: 'D', label: 'ADDITIONAL CVD' },
  { value: 'F', label: 'SAFE GUARD' },
  { value: 'G', label: 'AGGREGATE' },
  { value: 'R', label: 'REIMPORT' },
  { value: 'S', label: 'SAPTA' },
  { value: 'W', label: 'SOCIAL WELFARE SURCHARGE' },
];
const subTypeLabel = (code) => (SUB_TYPES.find((option) => option.value === String(code || '').toUpperCase()) || {}).label || '';
const NOTIFICATION_TYPES = [
  { value: 'CUSTOM', label: 'CUSTOM (BCD)' },
  { value: 'IGST', label: 'IGST' },
  { value: 'SWS', label: 'SWS (SURCHARGE)' },
  { value: 'ADD', label: 'ANTI-DUMPING' },
  { value: 'EXCISE', label: 'EXCISE' },
  { value: 'IGST_EXEMPTION', label: 'IGST EXEMPTION' },
  { value: 'COMP_CESS', label: 'COMPENSATION CESS' },
  { value: 'AIDC', label: 'AIDC' },
];
const NOTIFICATION_NO = /^\d{1,3}\/\d{4}/;
// IGST notifications from iCAFFE carry up to 20,000 serial rows (009/2025): the grid shows at most this many of the matching rows
const DETAIL_LIMIT = 300;

// DutyFlag, DutyAmount, DutyUqc, SubType and Conditional may be left out of a sheet: the master then keeps what it has
const TEMPLATE_CSV = 'NotifNo,Type,HeaderDate,SerialNo,TariffHead,SpecificSeries,DutyRate,DetailDate,ItemDescription,ConditionNo,DutyFlag,DutyAmount,DutyUqc,SubType,Conditional\n'
  + '050/2017,CUSTOM,2017-06-30,1,8401,,5.00,2017-06-30,Nuclear reactors,9,ADVALOREM,,,C,Y\n'
  + '011/2018,SWS,2018-02-02,2,2710,,3.00,2018-02-02,Petroleum oils,,,,,W,\n'
  + '050/2017,CUSTOM,2017-06-30,99,5201,,10.00,2017-06-30,Sample: 10% or Rs 35 per kg whichever is lower,,LOWER,35,KGS,C,\n';

// a sheet column is found by its header name, whatever its case / spaces / punctuation
const pickColumn = (sheetRow, ...names) => {
  const header = Object.keys(sheetRow).find((key) => names.includes(key.replace(/[^a-z]/gi, '').toLowerCase()));
  return header ? String(sheetRow[header]).trim() : '';
};

// a tariff head that lost its leading zero in Excel (1011010) gets it back (01011010)
const padTariffHead = (head) => {
  const digits = String(head || '').replace(/\s/g, '');
  return /^\d+$/.test(digits) && [3, 5, 7].includes(digits.length) ? `0${digits}` : digits;
};

const toUploadRow = (sheetRow) => ({
  notifNo: pickColumn(sheetRow, 'notifno', 'notificationno', 'notification'),
  type: (pickColumn(sheetRow, 'type') || 'CUSTOM').toUpperCase(),
  headerDate: pickColumn(sheetRow, 'headerdate', 'notificationdate', 'date'),
  serialNo: pickColumn(sheetRow, 'serialno', 'slno', 'srno', 'serial'),
  tariffHead: padTariffHead(pickColumn(sheetRow, 'tariffhead', 'cth', 'hsn', 'tariffitem')),
  specificSeries: pickColumn(sheetRow, 'specificseries'),
  dutyRate: pickColumn(sheetRow, 'dutyrate', 'rate'),
  detailDate: pickColumn(sheetRow, 'detaildate', 'effectivedate'),
  itemDescription: pickColumn(sheetRow, 'itemdescription', 'description'),
  conditionNo: pickColumn(sheetRow, 'conditionno', 'condition'),
  dutyFlag: pickColumn(sheetRow, 'dutyflag', 'flag'),
  dutyAmount: pickColumn(sheetRow, 'dutyamount', 'amount'),
  dutyUqc: pickColumn(sheetRow, 'dutyuqc', 'uqc', 'unit'),
  subType: pickColumn(sheetRow, 'subtype'),
  conditional: pickColumn(sheetRow, 'conditional', 'conditionalflag'),
});

const formOf = (form, setForm) => ({ form, setField: (name) => (value) => setForm((current) => ({ ...current, [name]: value })) });

const NOTIFICATION_COLUMNS = [
  { key: 'notifNo', header: 'Notif No', className: 'tw:font-bold' },
  { key: 'type', header: 'Type', className: 'tw:font-semibold tw:text-primary' },
];

export default function DutyNotifMasterForm() {
  const [notifications, setNotifications] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null); // 'new' or a notification
  const [headerForm, setHeaderForm] = useState(EMPTY_HEADER);
  const [details, setDetails] = useState([]);
  const [detailQuery, setDetailQuery] = useState('');
  const [detailRow, setDetailRow] = useState(EMPTY_DETAIL);
  const detailsRequest = useRef(0);

  const headerReady = Boolean(selected) && selected !== 'new';

  // one notification's serial rows, read when it is picked (all notifications together have 200,000+ rows)
  const loadDetails = async (headerId) => {
    const request = ++detailsRequest.current;
    setDetails([]);
    if (!headerId) return;
    try {
      const rows = await mastersFormApi.dutyNotifDetails(headerId);
      if (request === detailsRequest.current) setDetails(Array.isArray(rows) ? rows : []);
    } catch (error) {
      console.error(error);
    }
  };

  const showNotification = (notification) => {
    setSelected(notification);
    setHeaderForm(notification);
    loadDetails(notification.id);
  };

  const loadNotifications = async (selection) => {
    try {
      const rows = await mastersFormApi.dutyNotifHeaders();
      setNotifications(rows);
      if (selection && selection !== 'new') {
        const updated = rows.find((notification) => notification.id === selection.id);
        if (updated) showNotification(updated);
      } else if (!selection && rows.length > 0) {
        showNotification(rows[0]);
      }
    } catch (error) {
      toast.error(`Error: could not load notifications - ${errorMessage(error)}`);
    }
  };

  useEffect(() => { loadNotifications(null); }, []);

  const downloadTemplate = () => downloadBlob(new Blob([TEMPLATE_CSV], { type: 'text/csv;charset=utf-8;' }), 'Duty_Notification_Template.csv');

  // CSV or Excel, read with SheetJS so a quoted description with commas ("Nuclear reactors, boilers") stays in one column
  const uploadFile = async ([file]) => {
    if (!file) return;
    let sheetRows;
    try {
      const workbook = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', raw: false });
      sheetRows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '', raw: false });
    } catch (error) {
      toast.error(`Error: file could not be read - ${error.message}`);
      return;
    }
    const rows = sheetRows.map(toUploadRow).filter((row) => row.notifNo);
    if (!rows.length) {
      toast.error('Error: no rows with a NotifNo column found - use Download Template');
      return;
    }
    try {
      const result = await mastersFormApi.bulkUploadDutyNotifs(rows);
      await loadNotifications(selected);
      toast.success(`Bulk upload successful: ${result.headers || 0} notification(s), ${result.created || 0} serial no(s) added, ${result.updated || 0} updated`);
    } catch (error) {
      toast.error(`Error: upload failed - ${errorMessage(error)}`);
    }
  };

  // the serial no row being edited belongs to the old notification: it is cleared when another one is picked
  const createNew = () => {
    setSelected('new');
    setHeaderForm(EMPTY_HEADER);
    setDetails([]);
    setDetailRow(EMPTY_DETAIL);
  };

  const pickNotification = (notification) => {
    showNotification(notification);
    setDetailRow(EMPTY_DETAIL);
  };

  const clearAll = () => {
    setSelected(null);
    setHeaderForm(EMPTY_HEADER);
    setDetails([]);
  };

  // a notification is switched off / on, not deleted (its serial numbers stay with it)
  const switchHeader = async () => {
    if (!headerForm.id) return;
    const changed = await switchRow('dutynotifs', headerForm, `notification ${headerForm.notifNo || ''} with its ${details.length} serial no(s)`);
    if (!changed) return;
    setHeaderForm({ ...headerForm, isActive: !headerForm.isActive });
    loadNotifications(selected);
  };

  const saveHeader = async () => {
    if (!headerForm.notifNo) {
      toast.error('Please enter the notification no');
      return;
    }
    if (!NOTIFICATION_NO.test(String(headerForm.notifNo).trim())) {
      toast.error('Please enter the notification no like 050/2017');
      return;
    }
    try {
      const saved = headerForm.id
        ? await masterRecordsApi.update('dutynotifs', headerForm.id, headerForm)
        : await masterRecordsApi.create('dutynotifs', headerForm);
      if (selected === 'new') {
        setSelected(saved);
        setHeaderForm(saved);
      }
      await loadNotifications(selected);
      toast.success('Notification saved successfully');
    } catch (error) {
      toast.error(`Error: not saved - ${errorMessage(error)}`);
    }
  };

  const saveDetail = async () => {
    if (!headerReady || !headerForm.id) {
      toast.error('Please save the notification first');
      return;
    }
    if (!detailRow.serialNo) {
      toast.error('Please enter the serial no');
      return;
    }
    // the CVD line is looked at only when it has a flag of its own
    const cvdFilled = flagWord(detailRow.cvdFlag) && flagWord(detailRow.cvdFlag) !== 'BLANK';
    const problem = dutyLineProblem(lineOf(detailRow, DUTY_NAMES), 'Effective Duty') || (cvdFilled ? dutyLineProblem(lineOf(detailRow, CVD_NAMES), 'Additional Duty (CVD)') : '');
    if (problem) {
      toast.error(problem);
      return;
    }
    try {
      const detail = { ...detailRow, headerId: headerForm.id };
      if (detailRow.id) await masterRecordsApi.update('dutynotifdetails', detailRow.id, detail);
      else await masterRecordsApi.create('dutynotifdetails', detail);
      setDetailRow(EMPTY_DETAIL);
      loadNotifications(selected);
    } catch (error) {
      toast.error(`Error: serial no not saved - ${errorMessage(error)}`);
    }
  };

  const editDetail = (detail) => setDetailRow({
    id: detail.id,
    serialNo: detail.serialNo || '',
    tariffHead: detail.tariffHead || '',
    specificSeries: detail.specificSeries || '',
    // a rate that was never given stays empty: opened as 0 it was saved back as "nil duty"
    dutyRate: detail.dutyRate === null || detail.dutyRate === undefined ? '' : detail.dutyRate,
    itemDescription: detail.itemDescription || '',
    conditionNo: detail.conditionNo || '',
    effectiveDate: detail.effectiveDate || '',
    // a row from before the flags: its rate is Advalorem, and one whose rate was never given stays Blank
    dutyFlag: flagWord(detail.dutyFlag) || (detail.dutyRate === null || detail.dutyRate === undefined || detail.dutyRate === '' ? 'BLANK' : 'ADVALOREM'),
    dutyAmount: Number(detail.dutyAmount) > 0 ? detail.dutyAmount : '',
    dutyUqc: detail.dutyUqc || '',
    cvdFlag: flagWord(detail.cvdFlag) || 'BLANK',
    cvdRate: Number(detail.cvdRate) > 0 ? detail.cvdRate : '',
    cvdAmount: Number(detail.cvdAmount) > 0 ? detail.cvdAmount : '',
    cvdUqc: detail.cvdUqc || '',
    subType: String(detail.subType || '').toUpperCase(),
    isConditional: Boolean(detail.isConditional),
    countryFlag: Boolean(detail.countryFlag),
  });

  const deleteDetail = async (detail) => {
    if (!(await askDelete('Delete this serial no?'))) return;
    try {
      await masterRecordsApi.remove('dutynotifdetails', detail.id);
      if (detailRow.id === detail.id) setDetailRow(EMPTY_DETAIL);
      loadNotifications(selected);
    } catch (error) {
      toast.error(`Error: not deleted - ${errorMessage(error)}`);
    }
  };

  const shownNotifications = notifications.filter((notification) => notification.notifNo?.toLowerCase().includes(search.toLowerCase()));

  const detailSearch = detailQuery.trim().toLowerCase();
  const matchedDetails = useMemo(() => (detailSearch
    ? details.filter((detail) => String(detail.serialNo || '').toLowerCase().startsWith(detailSearch)
      || String(detail.tariffHead || '').startsWith(detailSearch)
      || String(detail.itemDescription || '').toLowerCase().includes(detailSearch))
    : details), [details, detailSearch]);
  const shownDetails = matchedDetails.slice(0, DETAIL_LIMIT);

  const header = formOf(headerForm, setHeaderForm);
  // a new flag empties the boxes it closes, as iCAFFE does: Advalorem keeps the rate, Specific the amount and its unit
  const detailForm = {
    form: detailRow,
    setField: (name) => (value) => setDetailRow((current) => {
      if (name === 'dutyFlag') return withFlag(current, value, DUTY_NAMES);
      if (name === 'cvdFlag') return withFlag(current, value, CVD_NAMES);
      return { ...current, [name]: value };
    }),
  };
  const dutySides = sidesOfFlag(detailRow.dutyFlag);
  const cvdSides = flagWord(detailRow.cvdFlag) === 'BLANK' || !flagWord(detailRow.cvdFlag) ? { rate: false, amount: false } : sidesOfFlag(detailRow.cvdFlag);

  const detailColumns = [
    { key: 'serialNo', header: 'Serial', className: 'tw:font-bold tw:text-primary' },
    {
      key: 'tariffHead',
      header: 'HSN',
      className: 'tw:font-semibold tw:text-muted-foreground',
      cell: (detail) => `${detail.tariffHead || '-'} ${detail.specificSeries ? `(${detail.specificSeries})` : ''}`,
    },
    {
      key: 'itemDescription',
      header: 'Description',
      className: 'tw:max-w-[200px] tw:truncate tw:text-muted-foreground',
      cell: (detail) => <span title={detail.itemDescription}>{detail.itemDescription || '-'}</span>,
    },
    { key: 'conditionNo', header: 'Cond.', align: 'center', className: 'tw:font-bold tw:text-destructive', cell: (detail) => detail.conditionNo || '-' },
    {
      key: 'dutyRate',
      header: 'Effective Duty',
      align: 'center',
      className: 'tw:font-bold tw:text-primary',
      // "5%", "Rs 35 / KGS", "10% or Rs 35 / KGS (lower)"
      cell: (detail) => dutyText({ flag: detail.dutyFlag || 'ADVALOREM', rate: detail.dutyRate, amount: detail.dutyAmount, uqc: detail.dutyUqc }),
    },
    {
      key: 'cvdRate',
      header: 'Addl. Duty (CVD)',
      align: 'center',
      className: 'tw:text-muted-foreground',
      cell: (detail) => (flagWord(detail.cvdFlag) && flagWord(detail.cvdFlag) !== 'BLANK' ? dutyText({ flag: detail.cvdFlag, rate: detail.cvdRate, amount: detail.cvdAmount, uqc: detail.cvdUqc }) : '-'),
    },
    { key: 'subType', header: 'Sub Type', className: 'tw:text-muted-foreground', cell: (detail) => subTypeLabel(detail.subType) || '-' },
    {
      key: 'effectiveDate',
      header: 'Date',
      align: 'center',
      className: 'tw:text-muted-foreground',
      cell: (detail) => (detail.effectiveDate ? String(detail.effectiveDate).slice(0, 10).split('-').reverse().join('-') : '-'),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      cell: (detail) => (
        <span className="tw:inline-flex tw:gap-1">
          <Button variant="link" size="sm" onClick={() => editDetail(detail)}>EDIT</Button>
          <Button variant="link" size="sm" className="tw:text-destructive" onClick={() => deleteDetail(detail)}>REMOVE</Button>
        </span>
      ),
    },
  ];

  const detailEmptyText = !headerReady ? 'PLEASE SELECT OR CREATE A NOTIFICATION HEADER FIRST.'
    : details.length ? 'NO SERIAL MATCHES THE SEARCH.' : 'NO SERIAL NUMBERS ADDED YET.';

  return (
    <div className="tw:flex tw:flex-col tw:gap-4 tw:lg:h-full tw:lg:min-h-0 tw:lg:flex-row">
      <Card className="tw:flex tw:max-h-[40vh] tw:flex-col tw:gap-0 tw:overflow-hidden tw:p-0 tw:lg:max-h-none tw:lg:w-[280px] tw:lg:shrink-0">
        <div className="tw:flex tw:flex-col tw:gap-2 tw:border-b tw:border-border tw:p-3">
          <h3 className="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:text-[13px] tw:font-bold tw:tracking-[0.5px] tw:text-head tw:uppercase">
            <Search className="tw:size-4 tw:text-primary" /> Search Notification ({shownNotifications.length})
          </h3>
          <Input leftIcon={Search} data-allow-text="" placeholder="Search Notification No..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <DataTable columns={NOTIFICATION_COLUMNS} rows={shownNotifications} selectedKey={headerReady ? selected.id : undefined}
          onRowClick={pickNotification} emptyText="No records found." containerClassName="tw:min-h-0 tw:flex-1" />
      </Card>

      <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-4 tw:pb-4 tw:lg:overflow-y-auto">
        <Card>
          <CardHeader className="tw:flex-wrap tw:border-b tw:border-border tw:bg-primary/5 tw:py-2">
            <CardTitle icon={<FileText />}>NOTIFICATION</CardTitle>
            <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
              <Button title="Download Template" onClick={downloadTemplate}><Download /> TEMPLATE</Button>
              <FileButton accept=".csv,.xlsx,.xls" variant="success" onFiles={uploadFile}><Upload /> BULK UPLOAD</FileButton>
              <Separator orientation="vertical" className="tw:h-6" />
              <Button className="tw:border-dashed tw:border-primary tw:text-primary" onClick={createNew}><PlusCircle /> CREATE NEW</Button>
              <Button variant="secondary" onClick={clearAll}><RefreshCw /> CLEAR</Button>
              {headerForm.id && <Button className="tw:text-warning" onClick={switchHeader}>{headerForm.isActive ? 'SWITCH OFF' : 'SWITCH ON'}</Button>}
              <Button variant="default" onClick={saveHeader}><Save /> SAVE</Button>
            </div>
          </CardHeader>
          <CardContent className="tw:pt-3">
            <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-4 tw:sm:grid-cols-2 tw:lg:grid-cols-[1.5fr_1fr_1fr_0.5fr]">
              <TextField master={header} name="notifNo" label="Notification No" required upper placeholder="E.G. 050/2017" />
              <SelectField master={header} name="type" label="Type" required options={NOTIFICATION_TYPES} />
              <DateField master={header} name="effectiveDate" label="Effective Date" required />
              <CheckField master={header} label="Active" />
            </div>
          </CardContent>
        </Card>

        <Card className={cn('tw:flex-1', !headerReady && 'tw:pointer-events-none tw:opacity-60')}>
          <CardHeader className="tw:border-b tw:border-border tw:bg-page tw:py-2">
            <CardTitle icon={<Settings />} className="tw:text-muted-foreground">NOTIFICATION SERIAL NUMBERS</CardTitle>
          </CardHeader>
          <CardContent className="tw:gap-3 tw:pt-3">
            <div className="tw:flex tw:flex-col tw:gap-4 tw:rounded-md tw:border tw:border-dashed tw:border-border tw:bg-secondary tw:p-4">
              <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-4 tw:sm:grid-cols-2 tw:lg:grid-cols-5">
                <TextField master={detailForm} name="serialNo" label="Serial No" required upper placeholder="E.G. 1, 2A" />
                <TextField master={detailForm} name="tariffHead" label="Tariff Head" placeholder="HSN CODE" />
                <TextField master={detailForm} name="specificSeries" label="Series" placeholder="OPTIONAL" />
                <DateField master={detailForm} name="effectiveDate" label="Effective Date" />
                <SelectField master={detailForm} name="subType" label="Sub Type" options={SUB_TYPES} />
              </div>
              <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-4 tw:sm:grid-cols-2 tw:lg:grid-cols-[1.6fr_1fr_1fr_0.7fr]">
                <SelectField master={detailForm} name="dutyFlag" label="Effective Duty - Flag" required options={NOTIFICATION_FLAGS} />
                <NumberField master={detailForm} name="dutyRate" label="Rate (%)" placeholder="0.00" disabled={!dutySides.rate} />
                <NumberField master={detailForm} name="dutyAmount" label="Amount (Rs per unit)" placeholder="0.00" disabled={!dutySides.amount} />
                <TextField master={detailForm} name="dutyUqc" label="UQC" upper placeholder="E.G. KGS" maxLength={3} disabled={!dutySides.amount} />
              </div>
              <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-4 tw:sm:grid-cols-2 tw:lg:grid-cols-[1.6fr_1fr_1fr_0.7fr]">
                <SelectField master={detailForm} name="cvdFlag" label="Additional Duty (CVD) - Flag" options={NOTIFICATION_FLAGS} />
                <NumberField master={detailForm} name="cvdRate" label="Rate (%)" placeholder="0.00" disabled={!cvdSides.rate} />
                <NumberField master={detailForm} name="cvdAmount" label="Amount (Rs per unit)" placeholder="0.00" disabled={!cvdSides.amount} />
                <TextField master={detailForm} name="cvdUqc" label="UQC" upper placeholder="E.G. KGS" maxLength={3} disabled={!cvdSides.amount} />
              </div>
              <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-4 tw:md:grid-cols-[3fr_1fr_auto_auto_auto]">
                <TextField master={detailForm} name="itemDescription" label="Item Description (Goods)" placeholder="Description of goods exempted..." />
                <TextField master={detailForm} name="conditionNo" label="Condition No." placeholder="E.g., 9" />
                <CheckField master={detailForm} name="isConditional" label="Conditional" />
                <CheckField master={detailForm} name="countryFlag" label="Country Flag" />
                <Button variant={detailRow.id ? 'success' : 'outline'} onClick={saveDetail}>{detailRow.id ? '✓ UPDATE' : '+ ADD SERIAL'}</Button>
              </div>
            </div>

            <div className="tw:flex tw:flex-col tw:gap-2.5 tw:sm:flex-row tw:sm:items-center">
              <div className="tw:w-full tw:sm:max-w-[320px]">
                <Input data-allow-text="" placeholder="SEARCH SERIAL / HSN / DESCRIPTION" value={detailQuery} onChange={(event) => setDetailQuery(event.target.value)} />
              </div>
              <span className="tw:text-[11px] tw:font-semibold tw:text-muted-foreground">
                {matchedDetails.length > shownDetails.length
                  ? `Showing ${shownDetails.length} of ${matchedDetails.length} serial rows - search to narrow`
                  : `${matchedDetails.length} serial row(s)`}
              </span>
            </div>
            <DataTable columns={detailColumns} rows={shownDetails} emptyText={detailEmptyText} containerClassName="tw:flex-1 tw:rounded-md tw:border tw:border-border" />

            <p className="tw:m-0 tw:flex tw:items-center tw:gap-1.5 tw:text-[11px] tw:text-muted-foreground">
              <Zap className="tw:size-3.5 tw:text-primary" /> * IN JOB ENTRY, ENTERING NOTIFICATION NO WILL INSTANTLY FETCH THESE EXACT SERIAL NUMBERS.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
