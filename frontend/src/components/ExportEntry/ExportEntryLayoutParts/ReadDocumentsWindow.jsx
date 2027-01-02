import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import { Button, Modal, SearchSelect, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Textarea } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { repeatedBranchMessage, stateOfExporter } from '@/utils/partyBranch';
import { districtOfOrigin, firstSwInfoRows } from '@/utils/swInfoFirstRows';
import { adCodeOf, buyerOfInvoice, headerFromShipment, invoiceChargeRows, invoiceExtract, invoiceExtras, itemsForJob, matchExporter, settledSchemeCode, sheetText, shipmentOfInvoice, shipmentWarnings } from '@/utils/exportShipmentRead';
import { isNfeiJob } from '@/utils/exportSchemeParts';
import { listedRitcs, rodtepEnded } from '@/utils/rodtepDue';
import { loadForeignPorts } from '@/utils/foreignPorts';
import { getMaster } from '@/utils/masterCache';
import { getParties } from '@/utils/partiesCache';
import { elapsedText, waitForShipmentRead } from '@/utils/shipmentReadJob';
import { FILES_OF_ONE_READING, MAX_FILES_OF_A_MAIL, forgetReading, invoicesOfParts, isSharedPaper, keepReading, noInvoiceNote, papersLine, keptReadingOf, markInvoicePut, nextInvoiceToPut, partNote, readingParts } from '@/utils/shipmentReadParts';
import { tokenClaims } from '@/store/authStore';
import askConfirm from '../../common/askConfirm';
import { exportEntryApi } from '../exportEntryApi';
import { askSchemeDays } from '../useSchemeDays';
import { withFollowers } from '../Tabs/ExportHeaderTabParts/followFields';
import { exporterPickNotes, partyOptions, pickedPartyFields } from '../Tabs/ExportHeaderTabParts/helpers';
import { foreignAirportsFrom, foreignPortsFor, isIndianPort } from '../Tabs/ExportHeaderTabParts/hooks/useExportMasters';
import ExporterDgftWindow, { jobFieldsOfDgftBranch } from '../Tabs/ExportHeaderTabParts/sections/ExporterDgftWindow';
import { invoiceAsTyped } from '../Tabs/ExportInvoiceTabParts/hooks/useInvoiceCharges';
import { headerTotals, repricedItems } from '../Tabs/ExportInvoiceTabParts/invoiceRules';
import { districtsOf } from '../Tabs/ExportItemTabParts/districtCodes';
import { tariffLineOf } from '../Tabs/ExportItemTabParts/tariffLines';
import { invoiceFromExtract } from './aiExportInvoice';
import MailPickWindow from './MailPickWindow';

// a mail can carry the invoices of many shipments: all its files come into the window and are read eight at a time
const MAX_FILES = MAX_FILES_OF_A_MAIL;
const NO_READING = { readBy: '', notes: [], differences: [], comparedWith: '', tokens: null };
const clockText = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
// the long lists of the window: Party Master, RoDTEP schedule, airports, UN/LOCODE ports
const LONG_LISTS = 4;
// the boxes of the SB Header that copy another one (loading port, discharge country and port): what they become
// when the changes are made, as on the SB Header itself
const FOLLOWER_KEYS = ['loadingPortCode', 'loadingPortName', 'discCountryCode', 'discCountryName', 'discPortCode', 'discPortName'];
const followersOf = (job, changes) => {
  const next = withFollowers(job, changes);
  return Object.fromEntries(FOLLOWER_KEYS.filter((key) => next[key] !== job[key]).map((key) => [key, next[key]]));
};

// a master comes as a list, or as { data: [...] }
const listOf = (answer) => (Array.isArray(answer) ? answer : Array.isArray(answer?.data) ? answer.data : []);
const ACCEPTED = '.pdf,.jpg,.jpeg,.png,.webp,.xlsx,.xlsm,.xls';
const isSheetFile = (file) => /\.(xlsx|xlsm|xls)$/i.test(file.name);
const STATE_TEXT = { put: 'Goes into the job', kept: 'Box already filled - kept', show: 'Choose it yourself' };
const STATE_CLASS = { put: 'tw:text-emerald-700', kept: 'tw:text-amber-700', show: 'tw:text-muted-foreground' };

// the visible sheets of an Excel file as text; the server gets text, the workbook never leaves the browser
async function sheetsOf(file) {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const hidden = new Set((workbook.Workbook?.Sheets || []).filter((sheet) => sheet.Hidden).map((sheet) => sheet.name));
  return workbook.SheetNames.filter((name) => !hidden.has(name)).map((name) => ({
    name: `${file.name} / ${name}`,
    text: sheetText(XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, raw: false, defval: '' })),
  })).filter((sheet) => sheet.text);
}

// Which file is which paper, as the AI says it: the papers used for the chosen invoice (invoice, packing list, tax
// invoice, SLI ...) and the files that belong to no invoice (purchase bills, an e-way bill). A paper that is missing
// here was not read for this invoice.
function PapersLine({ invoice, others }) {
  const papers = (invoice && invoice.papers) || [];
  const rest = others || [];
  if (!papers.length && !rest.length) return null;
  return (
    <div className="tw:text-[12px] tw:normal-case">
      {papers.length > 0 && <p className="tw:m-0"><b>Papers of this invoice:</b> {papersLine(papers)}</p>}
      {rest.length > 0 && <p className="tw:m-0 tw:text-muted-foreground"><b>Of no invoice:</b> {papersLine(rest)}</p>}
    </div>
  );
}

function FileList({ files, onRemove }) {
  if (!files.length) return <p className="tw:text-[12px] tw:text-muted-foreground">No file added yet.</p>;
  return (
    <ul className="tw:flex tw:flex-col tw:gap-1 tw:text-[12px]">
      {files.map((file, index) => (
        <li key={`${file.name}-${index}`} className="tw:flex tw:items-center tw:gap-2">
          <span className="tw:min-w-0 tw:flex-1 tw:truncate" title={file.name}>{file.name}</span>
          <span className="tw:text-muted-foreground">{isSheetFile(file) ? 'Excel' : 'PDF / picture'}</span>
          <Button size="sm" onClick={() => onRemove(index)}>Remove</Button>
        </li>
      ))}
    </ul>
  );
}

const addressLine = (option) => [option.address1, option.address2, option.city, option.pinCode].map((part) => String(part || '').trim()).filter(Boolean).join(', ');

// Why the exporter boxes stay empty after "Put in the job" - said out loud, so nobody saves a job without one.
// '' when the exporter goes on the job or the job already has one.
function exporterNotPutNote(job, exporterMatch, partiesState, dgftBranch) {
  if (job.shipperId) return '';
  if (partiesState === 'failed') return 'The exporter was not put: the Party Master could not be read. Choose the exporter on the SB Header.';
  if (!exporterMatch) return 'The exporter was not put: it is not in the Party Master by IEC / GSTIN. Add the party, then choose it on the SB Header.';
  if (!exporterMatch.sure && !dgftBranch) return `The exporter was not put: ${exporterMatch.option.partyName} has ${exporterMatch.addresses} addresses and none fits the invoice clearly. Choose the exporter and its branch on the SB Header.`;
  return '';
}

// The exporter of the papers looked up in the Party Master, as the first row of the result:
//   state 'put' (the exporter and this address go on the job), 'kept' (the job has an exporter) or 'show'.
function exporterRow(shipment, job, exporterMatch, partiesState, dgftBranch) {
  const printed = shipment.exporter || {};
  const label = 'Exporter';
  if (job.shipperId) return { label, value: printed.name || '', state: 'kept', now: job.shipperName || '' };
  if (partiesState === 'loading') return { label, value: `${printed.name || ''} - looking in the Party Master...`, state: 'show' };
  if (!exporterMatch) return { label, value: `${printed.name || ''} - not found in the Party Master by IEC / GSTIN: add the party, then choose it`, state: 'show' };
  const { option, sure, why, addresses } = exporterMatch;
  if (dgftBranch) return { label, value: `${option.partyName} (branch ${jobFieldsOfDgftBranch(dgftBranch).shipperBranchSrNo}, ${dgftBranch.address}) - branch chosen from DGFT`, state: 'put' };
  const branch = option.branchSrNo ? `branch ${option.branchSrNo}, ` : '';
  if (!sure) return { label, value: `${option.partyName} - found, but it has ${addresses} addresses and none fits the invoice clearly: choose the branch, or look it up at DGFT`, state: 'show' };
  return { label, value: `${option.partyName} (${branch}${addressLine(option)}) - ${why}`, state: 'put' };
}

// what the reading has to say about itself: a reader that failed or stood in, the tokens it took and, when two
// readers were asked, every value they read differently. Who read is not said - it is the reader of Settings
function ReadersLine({ reading }) {
  const { notes, differences, comparedWith, tokens } = reading;
  const sameValues = comparedWith && differences.length === 0 ? `${comparedWith} read the same values.` : '';
  if (!notes.length && !tokens && !sameValues && !differences.length) return null;
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5 tw:text-[12px]">
      <p className="tw:m-0 tw:text-muted-foreground">
        {[...notes, sameValues].filter(Boolean).join(' ')}{' '}
        {tokens && <span className="tw:text-[11px] tw:opacity-70" title="Tokens Claude counted for this reading: what it read / what it answered">{tokens.input.toLocaleString('en-IN')} in / {tokens.output.toLocaleString('en-IN')} out</span>}
      </p>
      {differences.length > 0 && (
        <div className="tw:rounded tw:border tw:border-red-300 tw:bg-red-50 tw:px-2.5 tw:py-1.5 tw:text-red-900">
          <p className="tw:m-0 tw:font-semibold">{comparedWith} read {differences.length} value(s) differently - compare these with the papers first</p>
          <ul className="tw:m-0 tw:list-disc tw:pl-4">
            {differences.map((difference) => (
              <li key={difference.field}>{difference.field}: <b>{difference.first}</b> (used) / <b>{difference.second}</b> ({comparedWith})</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// One scheme code for every item of the invoice: an invoice of a hundred items is one scheme nearly always, and the
// operator should not have to set it a hundred times. The box starts from what the papers settle (19, 21) and can be
// changed or emptied; an NFEI job is scheme 99 throughout.
const NFEI_SCHEME_CODE = '99';
function SchemeForAll({ schemes, value, onChange, isNfei, itemCount }) {
  const options = useMemo(() => (schemes || []).filter((scheme) => scheme && scheme.code).map((scheme) => ({ value: String(scheme.code), label: `${scheme.code} - ${scheme.desc || ''}` })), [schemes]);
  let hint = 'Empty: each item keeps what the papers settle for it; the rest is chosen on the Items tab.';
  if (isNfei) hint = 'NFEI job: every item is scheme 99.';
  else if (value) hint = `Goes on all ${itemCount} item(s) of this invoice when you press "Put in the job".`;
  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
      <label htmlFor="scheme-for-all" className="tw:font-semibold">Scheme for all items</label>
      <SearchSelect id="scheme-for-all" className="tw:w-[340px] tw:flex-none" placeholder="As the papers say, item by item" options={options}
        value={value} onValueChange={onChange} disabled={isNfei} />
      <span className="tw:text-muted-foreground">{hint}</span>
    </div>
  );
}

function ReadResult({ shipment, invoiceIndex, job, exporterMatch, partiesState, extraWarnings, places, dgftBranch, onAskDgft, schemes, schemeForAll, setSchemeForAll, isNfei , originRow, invoiceRows, chosenKey, onChoose, put }) {
  const invoices = shipment.invoices || [];
  // the state and district of origin are shown as they go on the items, not as the papers print them
  // the charges of the chosen invoice come first, worked out the way "Put in the job" puts them on the Invoices tab
  const chargeRows = invoices[invoiceIndex]
    ? invoiceChargeRows(invoices[invoiceIndex], { ...invoiceFromExtract(invoiceExtract(shipment, invoiceIndex)).invoice, ...invoiceExtras(shipment, invoiceIndex, job) })
    : [];
  const rows = [...chargeRows, exporterRow(shipment, job, exporterMatch, partiesState, dgftBranch), ...headerFromShipment(shipment, job, places).rows.filter((row) => row.label !== 'Exporter')]
    .map((row) => (originRow && row.label === originRow.label ? originRow : row));
  const warnings = [...shipmentWarnings(shipment, invoiceIndex, job, { schemeForAll }), ...extraWarnings];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3 tw:text-[12px]">
      <div>
        <p className="tw:mb-1 tw:font-semibold">Invoices read</p>
        {invoiceRows.length === 0 && <p className="tw:text-red-700">No invoice was read from these papers.</p>}
        {/* every invoice of every part read, once; each one goes into its own job */}
        <div className="tw:max-h-[190px] tw:overflow-y-auto">
          {invoiceRows.map((row) => (
            <label key={row.key} className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:py-0.5">
              <input type="radio" name="invoice-read" checked={row.key === chosenKey} onChange={() => onChoose(row.key)} />
              <span className="tw:font-medium">{row.invoiceNo || '(no number)'}</span>
              <span>{row.invoiceDate}</span>
              <span>{row.currency} {row.totalValue}</span>
              <span>{row.incoterm}</span>
              <span className="tw:text-muted-foreground">{row.itemCount} item(s)</span>
              {invoiceRows.length > 1 && row.consignee && <span className="tw:max-w-[230px] tw:truncate tw:text-muted-foreground" title={row.consignee}>{row.consignee}</span>}
              {put[row.key] && <span className="tw:font-semibold tw:text-emerald-700">put in {put[row.key].jobNo ? `job ${put[row.key].jobNo}` : 'a job'} at {clockText(put[row.key].at)}</span>}
            </label>
          ))}
        </div>
      </div>
      {invoiceRows.length > 0 && invoices.length > 0 && (
        <SchemeForAll schemes={schemes} value={schemeForAll} onChange={setSchemeForAll} isNfei={isNfei} itemCount={((invoices[invoiceIndex] || {}).items || []).length} />
      )}
      {warnings.length > 0 && (
        <div className="tw:rounded tw:border tw:border-amber-400 tw:bg-amber-50 tw:px-2.5 tw:py-1.5 tw:text-amber-900">
          <p className="tw:font-semibold">Check before you save</p>
          <ul className="tw:list-disc tw:pl-4">{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        </div>
      )}
      {(shipment.otherInstructions || []).length > 0 && (
        <div className="tw:rounded tw:border tw:border-border tw:bg-muted/40 tw:px-2.5 tw:py-1.5 tw:text-foreground">
          <p className="tw:font-semibold">Other instructions in the mail (not for the shipping bill)</p>
          <ul className="tw:list-disc tw:pl-4">{shipment.otherInstructions.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      )}
      <Table className="tw:text-[12px]" containerClassName="tw:max-h-[260px]">
        <TableHeader sticky>
          <TableRow>
            <TableHead className="tw:w-[190px]">Read from the papers</TableHead>
            <TableHead>Value</TableHead>
            <TableHead className="tw:w-[190px]">What happens</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.label}>
              <TableCell>{row.label}</TableCell>
              <TableCell className="tw:break-words">{row.value}{row.state === 'kept' ? <span className="tw:text-muted-foreground"> (job has: {row.now})</span> : null}</TableCell>
              <TableCell className={STATE_CLASS[row.state]}>
                {STATE_TEXT[row.state]}
                {row.label === 'Exporter' && onAskDgft && <Button size="sm" className="tw:ml-2" onClick={onAskDgft}>DGFT</Button>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// "AI Read Documents": the papers of one shipment as they came by mail - invoice and packing list as PDF or Excel
// and the text of the mail - are read together. The window shows what was read; nothing reaches the job until
// "Put in the job", and nothing is saved until the operator saves the job.
export default function ReadDocumentsWindow({ exportData, items, setExportData, setItems, onNewJob, onInvoicePut, onClose }) {
  const [files, setFiles] = useState([]);
  const [mailText, setMailText] = useState('');
  const [isReading, setIsReading] = useState(false);
  // The papers are read in parts of eight files; `parts` holds the reading of each. The reading is kept after the
  // window closes (utils/shipmentReadParts.js), so the next job starts from it: the window opens on the invoices read.
  const owner = tokenClaims().id;
  const [keptAtOpen] = useState(() => keptReadingOf(owner));
  const [parts, setParts] = useState(() => keptAtOpen?.parts || []);
  // which invoices went into a job already: { '<part>:<invoice>': { jobNo, at } }
  const [put, setPut] = useState(() => keptAtOpen?.put || {});
  // when it was read, how many files in how many parts, and the files a failed part left unread
  const [readInfo, setReadInfo] = useState(() => keptAtOpen?.readInfo || null);
  const invoiceRows = useMemo(() => invoicesOfParts(parts), [parts]);
  const [chosenKey, setChosenKey] = useState(() => nextInvoiceToPut(invoicesOfParts(keptAtOpen?.parts || []), keptAtOpen?.put)?.key || '');
  const chosenRow = invoiceRows.find((row) => row.key === chosenKey) || invoiceRows[0] || null;
  const chosenPart = parts[chosenRow ? chosenRow.part : 0] || null;
  // the reading the chosen invoice is in, and the invoice's place in it
  const shipment = chosenPart ? chosenPart.data : null;
  // who read that part, what went differently than asked, and where two readers disagree
  const reading = chosenPart ? chosenPart.reading : NO_READING;
  const invoiceIndex = chosenRow ? chosenRow.index : 0;
  const clearReading = () => { setParts([]); setPut({}); setReadInfo(null); setChosenKey(''); };
  // the exporters of the Party Master, to find the one of the papers and the address the invoice prints
  const [parties, setParties] = useState([]);
  const [partiesState, setPartiesState] = useState('loading');
  // the Currency master, for today's exchange rate of the invoice; without it the rate is left for the Invoices tab
  const [currencies, setCurrencies] = useState([]);
  const [schemes, setSchemes] = useState([]);
  const [rodteps, setRodteps] = useState([]);
  const [states, setStates] = useState([]);
  const [countries, setCountries] = useState([]);
  const [ports, setPorts] = useState([]);
  const [airports, setAirports] = useState([]);
  const [locodes, setLocodes] = useState([]);
  const places = useMemo(() => ({
    countries,
    customsPorts: ports.filter(isIndianPort),
    // The header's own list, and every UN/LOCODE row once more under its own name: an airport the airport list
    // files under a village (Lyon's LYS) is then still seen as a second airport of the city, and nothing is guessed
    foreignPorts: [...foreignPortsFor(ports, airports, locodes, String(shipment?.shipmentMode || exportData.shipmentMode || 'AIR').toUpperCase()), ...locodes],
  }), [countries, ports, airports, locodes, shipment, exportData.shipmentMode]);
  const [isPutting, setIsPutting] = useState(false);
  useEffect(() => {
    let isOpen = true;
    getMaster('/masters/currencies').then((list) => { if (isOpen && Array.isArray(list)) setCurrencies(list); }).catch(() => {});
    // the scheme codes and the RoDTEP schedule, for the scheme and the RoDTEP flag of the items
    getMaster('/masters/schemecodes').then((list) => { if (isOpen) setSchemes(listOf(list)); }).catch(() => {});
    getMaster('/masters/states').then((list) => { if (isOpen) setStates(listOf(list)); }).catch(() => {});
    // the places of the SB Header: countries, our ports, and the foreign ports the header itself offers
    getMaster('/masters/countries').then((list) => { if (isOpen) setCountries(listOf(list)); }).catch(() => {});
    getMaster('/masters/ports').then((list) => { if (isOpen) setPorts(listOf(list).map((port) => ({ portCode: port.portCode, portName: port.portName, category: port.category || 'ICD' }))); }).catch(() => {});
    return () => { isOpen = false; };
  }, []);
  const isWindowOpen = useRef(true);
  useEffect(() => { isWindowOpen.current = true; return () => { isWindowOpen.current = false; }; }, []);
  // The long lists (Party Master, RoDTEP schedule, airports, UN/LOCODE ports) are only needed once papers are read.
  // They are asked for one after another, from the moment there is something to read, and the next one is not
  // started while a reading is on its way. All four at once kept the mailbox list waiting behind them, and landing
  // on the server together with the reading itself is more than it should carry at one moment.
  const [longListsLeft, setLongListsLeft] = useState(LONG_LISTS);
  const isLongListBusy = useRef(false);
  const hasPapers = files.length > 0 || Boolean(mailText.trim()) || Boolean(shipment);
  useEffect(() => {
    if (!hasPapers || isReading || isLongListBusy.current || longListsLeft <= 0) return;
    const ifOpen = (put) => (list) => { if (isWindowOpen.current) put(list); };
    const loaders = [
      () => getParties()
        .then(ifOpen((list) => { setParties(Array.isArray(list) ? list : []); setPartiesState('ready'); }))
        .catch(ifOpen(() => setPartiesState('failed'))),
      () => exportEntryApi.itemRodteps().then(ifOpen((list) => setRodteps(listOf(list)))),
      () => exportEntryApi.headerAirports().then(ifOpen((list) => setAirports(foreignAirportsFrom(list)))),
      () => loadForeignPorts().then(ifOpen((list) => setLocodes(listOf(list)))),
    ];
    isLongListBusy.current = true;
    // a list that cannot be read counts as arrived: its boxes are then left for the operator, as before
    loaders[LONG_LISTS - longListsLeft]().catch(() => {}).finally(() => {
      isLongListBusy.current = false;
      if (isWindowOpen.current) setLongListsLeft((left) => left - 1);
    });
  }, [hasPapers, isReading, longListsLeft]);
  const exporterOptions = useMemo(() => partyOptions(parties, 'SHIPPER'), [parties]);
  const exporterMatch = useMemo(() => (shipment ? matchExporter(exporterOptions, shipment.exporter) : null), [exporterOptions, shipment]);
  // a branch the operator chose from DGFT's list for this exporter (when the invoice address fits no saved branch)
  const [dgftBranch, setDgftBranch] = useState(null);
  const [isDgftOpen, setIsDgftOpen] = useState(false);
  useEffect(() => { setDgftBranch(null); }, [shipment]);
  const pickExporter = Boolean(exporterMatch && (exporterMatch.sure || dgftBranch) && !exportData.shipperId);
  const canAskDgft = Boolean(exporterMatch && !exportData.shipperId);
  // several invoices are several shipping bills: everything below is read as the chosen invoice sees it
  const chosen = useMemo(() => (shipment ? shipmentOfInvoice(shipment, invoiceIndex) : null), [shipment, invoiceIndex]);
  // the scheme for every item of the chosen invoice: it starts from what the papers settle and is the operator's to change
  const [schemeForAll, setSchemeForAll] = useState('');
  useEffect(() => { setSchemeForAll(shipment ? settledSchemeCode(shipment, invoiceIndex) : ''); }, [shipment, invoiceIndex]);
  const isNfei = isNfeiJob(exportData);
  const schemeOnItems = isNfei ? NFEI_SCHEME_CODE : schemeForAll;
  const mailAdCode = shipment ? adCodeOf(shipment.exporter?.adCode || shipment.adCode) : '';
  const savedAdCodes = (parties.find((party) => party.id === exporterMatch?.option.partyId)?.adCodes || []).map((entry) => adCodeOf(entry?.adCode ?? entry?.code ?? entry)).filter(Boolean);
  const repeatedNote = exporterMatch && !dgftBranch ? repeatedBranchMessage(parties.find((party) => party.id === exporterMatch?.option.partyId)?.branches) : '';
  // where the goods come from: the exporter's state (by its GSTIN when the State box is no state), and the district -
  // the one set on the exporter's branch in the Party Master, else the one the AI read or worked out from the address
  const originOfGoods = useMemo(() => {
    if (!chosen) return null;
    const printed = chosen.exporter || {};
    const state = stateOfExporter(states, printed.state, printed.gstin || (pickExporter ? exporterMatch.option.gstin : '') || exportData.gstnId);
    if (!state) return null;
    // a branch taken from DGFT's list is not a branch of the Party Master: it has no district set
    const pickedBranchDistrict = dgftBranch ? '' : exporterMatch?.option.districtCode;
    const branchDistrictCode = pickExporter ? pickedBranchDistrict : exportData.shipperDistrictCode;
    return { sourceState: state.stateName, stateCode: state.taxCode, district: districtOfOrigin({ districts: districtsOf(state.taxCode), branchDistrictCode, readDistrict: printed.district }) };
  }, [chosen, states, pickExporter, exporterMatch, dgftBranch, exportData.gstnId, exportData.shipperDistrictCode]);
  const districtNote = {
    read: `District of origin ${originOfGoods?.district.name} is worked out from the exporter's address, it is not set in the Party Master - check it on the Items tab. Set the district on the exporter's branch in the Party Master and it is not guessed again.`,
    '': 'No district of origin could be told - choose it on the Items tab, and set it on the exporter\'s branch in the Party Master so the next job has it.',
  }[originOfGoods ? originOfGoods.district.from : 'branch'];
  const DISTRICT_SOURCE = { branch: 'the district of the exporter\'s branch in the Party Master', read: 'worked out from the address - check it', '': 'no district could be told - choose it on the Items tab' };
  const originRow = originOfGoods
    ? { label: 'State / District of origin', value: `${originOfGoods.sourceState}, ${originOfGoods.district.name || '-'} (${DISTRICT_SOURCE[originOfGoods.district.from]})`, state: originOfGoods.district.code ? 'put' : 'show' }
    : null;
  // an invoice number read off a waybill or a packing list alone has no value and no items to give
  const withoutInvoice = chosenRow && shipment ? noInvoiceNote(((shipment.invoices || [])[invoiceIndex] || {}).papers) : '';
  const partNotes = [
    ...(withoutInvoice ? [withoutInvoice] : []),
    ...(readInfo && readInfo.unread && readInfo.unread.length ? [`Not read, as a part failed: ${readInfo.unread.join(', ')}. Read these files again.`] : []),
    ...(readInfo && readInfo.partCount > 1 ? [`The ${readInfo.fileCount} files were read in ${readInfo.partCount} parts of up to ${FILES_OF_ONE_READING}. Papers of one invoice that were in different parts (the invoice here, its packing list or tax invoice there) are not joined - when the weights, packages or tax of this invoice are missing, read its files together.`] : []),
  ];
  const extraWarnings = [
    ...partNotes,
    ...(districtNote ? [districtNote] : []),
    ...(repeatedNote ? [repeatedNote] : []),
    ...(partiesState === 'failed' ? ['The Party Master could not be read - choose the exporter yourself.'] : []),
    ...(pickExporter && mailAdCode && savedAdCodes.length && !savedAdCodes.includes(mailAdCode) ? [`AD code ${mailAdCode} of the papers is not among the AD codes of this exporter in the Party Master (${savedAdCodes.join(', ')}).`] : []),
  ];

  // "From the mailbox": the files and the text of a mail of the office mailbox take the place of what was added
  const [isMailListOpen, setIsMailListOpen] = useState(false);
  const [mailUsed, setMailUsed] = useState(() => keptAtOpen?.mailUsed || null);
  const takeMail = (mail) => {
    setFiles((mail.files || []).slice(0, MAX_FILES));
    setMailText(mail.text || '');
    setMailUsed({ from: mail.from, subject: mail.subject, left: mail.left || [], mails: mail.mails || 1, replies: mail.replies || 0 });
    clearReading();
    setIsMailListOpen(false);
    toast.success(`${(mail.files || []).length} file(s) and the text of the mail are in the window - press Read`);
  };

  const addFiles = (event) => {
    const chosen = [...(event.target.files || [])];
    event.target.value = '';
    setFiles((current) => {
      const next = [...current, ...chosen];
      if (next.length > MAX_FILES) toast.error(`Only ${MAX_FILES} files are taken at a time`);
      return next.slice(0, MAX_FILES);
    });
  };

  // what the reading is doing right now and since when, for the line at the foot of the window
  const [progress, setProgress] = useState({ step: '', startedAt: 0 });
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (!isReading) return undefined;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isReading]);

  // The reading is a job on the server: the papers are handed over, then the server is asked every two seconds how
  // far it is (utils/shipmentReadJob.js). The window shows each step with the time, so it is plain that it is working.
  const readPapers = async () => {
    setIsReading(true);
    setProgress({ step: 'Sending the papers to the server', startedAt: Date.now() });
    setClock(Date.now());
    const toastId = toast.loading('Reading the documents with AI...');
    // more than eight files are read in parts, one after the other; files of one invoice stay in one part
    const groups = files.length ? readingParts(files.map((file) => file.name), FILES_OF_ONE_READING) : [[]];
    const namesFrom = (first) => groups.slice(first).flat().map((position) => files[position].name);
    const done = [];
    // for the message when it goes wrong: did the papers arrive at all?
    let hasArrived = false;
    let problem = '';
    try {
      for (let at = 0; at < groups.length; at += 1) {
        const partFiles = groups[at].map((position) => files[position]);
        const label = groups.length > 1 ? `Part ${at + 1} of ${groups.length}: ` : '';
        const showStep = (step) => setProgress((current) => ({ ...current, step: `${label}${step}` }));
        hasArrived = false;
        showStep(`Sending ${partFiles.length ? `${partFiles.length} file(s)` : 'the text'} to the server`);
        const formData = new FormData();
        partFiles.filter((file) => !isSheetFile(file)).forEach((file) => formData.append('pdf', file));
        const sheets = (await Promise.all(partFiles.filter(isSheetFile).map(sheetsOf))).flat();
        formData.append('sheets', JSON.stringify(sheets));
        formData.append('mailText', `${mailText.trim() ? partNote(at + 1, groups.length) : ''}${mailText}`);
        const started = await exportEntryApi.startShipmentRead(formData);
        hasArrived = true;
        showStep('The papers reached the server');
        const reply = await waitForShipmentRead(started, exportEntryApi.shipmentReadStatus, showStep, { isWanted: () => isWindowOpen.current });
        // the window was closed while it waited: nobody is there to show it to
        if (!reply) { toast.dismiss(toastId); return; }
        if (!reply.success || !reply.data) { problem = `AI could not read the documents: ${reply.error || 'no data'}`; break; }
        done.push({
          data: reply.data,
          files: partFiles.map((file) => file.name),
          reading: { readBy: reply.readBy || '', notes: reply.readerNotes || [], differences: reply.differences || [], comparedWith: reply.comparedWith || '', tokens: reply.claudeTokens || null },
        });
      }
    } catch (error) {
      if (hasArrived) problem = `The documents were not read: ${errorMessage(error)}`;
      else if (error.response) problem = `The server did not take the papers: ${errorMessage(error)}`;
      else problem = `The papers did not reach the server (${errorMessage(error)}). Check the internet connection and press Read again.`;
    } finally {
      setIsReading(false);
    }
    // what was read is shown and kept even when a later part failed: it is paid for, and its invoices are good
    // a paper read with every part (an SLI) counts as read once a part with it is done
    const readNames = new Set(done.flatMap((part) => part.files));
    const unread = problem ? [...new Set(namesFrom(done.length))].filter((name) => !readNames.has(name)) : [];
    if (done.length) {
      const info = { readAt: Date.now(), fileCount: files.length, partCount: groups.length, unread };
      const rows = invoicesOfParts(done);
      setParts(done);
      setPut({});
      setReadInfo(info);
      setChosenKey(rows[0]?.key || '');
      keepReading(owner, { parts: done, mailUsed, readInfo: info, put: {}, readAt: info.readAt });
      if (!problem) toast.success(`${rows.length} invoice(s) read${groups.length > 1 ? ` in ${groups.length} parts` : ''} - check them below`, { id: toastId });
    }
    if (problem) {
      const partly = done.length ? ` Part ${done.length + 1} of ${groups.length} failed: the ${done.length} part(s) before it are shown, ${unread.length} file(s) are not read.` : '';
      toast.error(`${problem}${partly}`, { id: toastId, duration: 15000 });
    }
  };

  // every item with its state and district of origin and the six SW Info rows the item form would make; the unit
  // of the quantity rows comes from the Tariff master (asked per RITC), the RoDTEP schedule's when it has no line
  // rodtep: { ended, listed } - the RoDTEP row is made only while the Shipping Bill carries it (utils/rodtepDue.js)
  const withOriginAndSwInfo = (jobItems, origin, rodtep) => Promise.all(jobItems.map(async (item, index) => {
    const line = await tariffLineOf(item.ritc).catch(() => null);
    const schedule = rodteps.find((one) => String(one.tariffItem || '') === String(item.ritc || ''));
    const placed = { ...item, ...(origin || {}) };
    // SW Statement starts at Y as on a new item typed by hand; the operator sets it to N where it is not wanted
    return { ...placed, swInfo: 'Y', swStatement: placed.swStatement || 'Y', swInfos: firstSwInfoRows({ item: placed, stateCode: origin?.stateCode, districtCode: origin?.districtCode, tariffUnit: line?.uqc, scheduleUnit: schedule?.uqc, firstId: Date.now() + index * 10, rodtep }) };
  }));

  const putInJob = async () => {
    if ((exportData.invoices || []).length || (items || []).length) {
      const replace = await askConfirm({ title: 'Replace invoices and items?', message: 'Replace the invoices and items of this job with the ones read from the documents?', okLabel: 'Replace them', cancelLabel: 'Keep them' });
      if (!replace) return;
    }
    const { invoice, items: readItems } = invoiceFromExtract(invoiceExtract(chosen, invoiceIndex));
    const { patch } = headerFromShipment(chosen, exportData, places);
    // the invoice as the Invoices tab would have left it after typing: today's rate of the Currency master, the
    // charges and the FOB worked out - so the items get their FOB and PMV here and now
    const readInvoice = invoiceAsTyped({ ...invoice, ...invoiceExtras(chosen, invoiceIndex, exportData), ...buyerOfInvoice(chosen) }, currencies);
    // the exporter goes on the job exactly as when the operator picks it in the Exporter box (address, GSTIN, PAN,
    // drawback account); the AD code of the papers then wins over the one of the Party Master
    if (pickExporter) exporterPickNotes(exporterMatch.option, parties, exportData).forEach((note) => toast(note, { icon: '⚠️', duration: 12000 }));
    const notPut = exporterNotPutNote(exportData, exporterMatch, partiesState, dgftBranch);
    if (notPut) toast.error(notPut, { duration: 15000 });
    // where the goods come from: the exporter's state (by its GSTIN when the State box is no state), and the district
    // the papers name; both go on the items and into their SW Info rows
    const origin = originOfGoods ? { sourceState: originOfGoods.sourceState, stateCode: originOfGoods.stateCode, districtCode: originOfGoods.district.code } : null;
    setExportData((current) => ({
      ...current,
      ...(origin && !current.stateOriginCode ? { stateOriginCode: origin.stateCode, stateOriginName: origin.sourceState } : {}),
      ...(pickExporter && !current.shipperId ? pickedPartyFields(exporterMatch.option, 'SHIPPER', parties, current) : {}),
      ...(pickExporter && !current.shipperId && dgftBranch ? jobFieldsOfDgftBranch(dgftBranch) : {}),
      // the loading port follows the location and the discharge side the destination side, as on the SB Header
      ...patch,
      ...followersOf(current, patch),
      invoices: [readInvoice],
      ...headerTotals([readInvoice]),
    }));
    // the Invoices tab opens this invoice in its form, so its freight, insurance and commission are seen at once
    onInvoicePut?.({ id: readInvoice.id, no: readInvoice.no });
    // after the last day of RoDTEP no item claims it and none says "RoDTEP: no", as on the item form
    const ended = rodtepEnded(await askSchemeDays(), exportData);
    const jobItems = itemsForJob({ shipment: chosen, invoiceIndex, items: readItems, schemes, rodteps, job: exportData, schemeForAll: schemeOnItems, rodtepEnded: ended });
    setItems(repricedItems(await withOriginAndSwInfo(jobItems, origin, { ended, listed: listedRitcs(rodteps) }), [readInvoice], currencies));
    toast.success(`Invoice ${invoice.no || '(no number)'} with ${readItems.length} item(s) is on the job - check every tab, then save`, { duration: 7000 });
    // the reading stays for the next job; this invoice is noted as done
    if (chosenRow) setPut(markInvoicePut(chosenRow.key, { jobNo: exportData.jobNo }));
    onClose();
  };

  const hasInvoice = Boolean(chosenRow && shipment && (shipment.invoices || []).length);
  // a job that already holds something: the next invoice of the reading belongs in a new job, not on top of this one
  const jobHasData = Boolean(exportData.id || exportData.shipperId || exportData.consigneeName || (exportData.invoices || []).length || (items || []).length);
  // "Put in a new job": the screen is cleared the usual way (it asks first), and once it is empty the invoice goes in
  const [isNewJobWanted, setIsNewJobWanted] = useState(false);
  const putInNewJob = async () => { if (await onNewJob()) setIsNewJobWanted(true); };
  useEffect(() => {
    if (!isNewJobWanted || jobHasData) return;
    setIsNewJobWanted(false);
    setIsPutting(true);
    putInJob().catch((error) => toast.error(errorMessage(error))).finally(() => setIsPutting(false));
  }, [isNewJobWanted, jobHasData]); // eslint-disable-line react-hooks/exhaustive-deps -- putInJob is the one of this render: it sees the cleared job
  const putCount = invoiceRows.filter((row) => put[row.key]).length;
  const startOver = () => { forgetReading(); clearReading(); setMailUsed(null); };
  // the Party Master is long and can come after the read: until it is here the exporter cannot be looked up, so
  // the job is not filled yet (a job that already has its exporter does not wait)
  const isWaitingForParties = (partiesState === 'loading' && !exportData.shipperId) || longListsLeft > 0;
  return (
    <Modal
      open title="AI Read Documents" width={900} closeOnOutside={false} onClose={onClose}
      description="Add the invoices and packing lists of a mail (PDF, picture or Excel) and paste what the client wrote. Every invoice read goes into its own job. Nothing is saved here."
      footer={(
        <>
          {isReading
            ? (
              <span role="status" className="tw:mr-auto tw:flex tw:min-w-0 tw:flex-1 tw:items-center tw:gap-2 tw:text-[12px] tw:normal-case">
                <Loader2 className="tw:size-4 tw:shrink-0 tw:animate-spin" />
                <span><b>{progress.step}</b> - {elapsedText(clock - progress.startedAt)} <span className="tw:text-muted-foreground">(usually 1 to 2 minutes)</span></span>
              </span>
            )
            : <span className="tw:mr-auto tw:text-[12px] tw:text-muted-foreground">AI can misread - compare with the papers before you save the job.</span>}
          <Button onClick={onClose}>Close</Button>
          <Button disabled={isReading || (!files.length && !mailText.trim())} onClick={readPapers}>{isReading ? `Reading... ${elapsedText(clock - progress.startedAt)}` : shipment ? 'Read again' : 'Read'}</Button>
          <Button variant={jobHasData && onNewJob ? undefined : 'default'} disabled={!hasInvoice || isReading || isPutting || isWaitingForParties} onClick={() => { setIsPutting(true); putInJob().catch((error) => toast.error(errorMessage(error))).finally(() => setIsPutting(false)); }}>{isPutting ? 'Putting...' : hasInvoice && isWaitingForParties ? 'Reading the masters...' : 'Put in the job'}</Button>
          {jobHasData && onNewJob && (
            <Button variant="default" title="Clears the screen for a new job (it asks first) and puts this invoice in it" disabled={!hasInvoice || isReading || isPutting || isWaitingForParties || isNewJobWanted} onClick={() => putInNewJob().catch((error) => toast.error(errorMessage(error)))}>Put in a new job</Button>
          )}
        </>
      )}
    >
      <div className="tw:flex tw:flex-col tw:gap-3">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-[12px]">
          <Button size="sm" variant="default" onClick={() => setIsMailListOpen(true)}>From the mailbox</Button>
          {mailUsed
            ? <span className="tw:normal-case">{mailUsed.mails > 1 ? `${mailUsed.mails} mails${mailUsed.replies ? ` (${mailUsed.replies} ${mailUsed.replies === 1 ? 'reply' : 'replies'} without files)` : ''} of ` : 'Mail of '}<b>{mailUsed.from}</b>: {mailUsed.subject}{mailUsed.left.length ? ` - not taken: ${mailUsed.left.join(', ')}` : ''}</span>
            : <span className="tw:text-muted-foreground">Take the files and the text straight from a mail of the office mailbox, or add them yourself below.</span>}
        </div>
        {isMailListOpen && <MailPickWindow onPick={takeMail} onClose={() => setIsMailListOpen(false)} />}
        <div className="tw:grid tw:grid-cols-1 tw:gap-3 tw:md:grid-cols-2">
          <div className="tw:flex tw:flex-col tw:gap-1.5">
            <p className="tw:text-[12px] tw:font-semibold">
              Documents ({files.length})
              {files.length > FILES_OF_ONE_READING && (
                <span className="tw:font-normal tw:normal-case tw:text-muted-foreground">
                  {' '}- read in {readingParts(files.map((file) => file.name), FILES_OF_ONE_READING).length} parts of up to {FILES_OF_ONE_READING} files, one after the other
                  {files.some((file) => isSharedPaper(file.name)) ? `; ${files.filter((file) => isSharedPaper(file.name)).map((file) => file.name).join(', ')} with every part` : ''}
                </span>
              )}
            </p>
            <input type="file" multiple accept={ACCEPTED} aria-label="Add documents" className="tw:text-[12px]" onChange={addFiles} />
            <FileList files={files} onRemove={(index) => setFiles((current) => current.filter((file, at) => at !== index))} />
          </div>
          <div className="tw:flex tw:flex-col tw:gap-1.5">
            <p className="tw:text-[12px] tw:font-semibold">Text of the mail (AD code, commission, declaration for Marks No ...)</p>
            <Textarea aria-label="Text of the mail" rows={6} className="tw:normal-case" value={mailText} onChange={(event) => setMailText(event.target.value)} placeholder="Paste the client's mail here" />
          </div>
        </div>
        {parts.length > 0 && readInfo && (
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded tw:border tw:border-border tw:bg-muted/40 tw:px-2.5 tw:py-1.5 tw:text-[12px] tw:normal-case">
            <span className="tw:min-w-0 tw:flex-1">
              Read at <b>{clockText(readInfo.readAt)}</b>: {readInfo.fileCount} file(s){readInfo.partCount > 1 ? ` in ${readInfo.partCount} parts` : ''}, <b>{invoiceRows.length} invoice(s)</b>{putCount ? `, ${putCount} already put in a job` : ''}.
              {' '}The reading is kept until other papers are read{invoiceRows.length > 1 ? ' - each invoice goes into its own job, and nothing is read twice.' : '.'}
            </span>
            <Button size="sm" onClick={startOver}>New reading</Button>
          </div>
        )}
        {shipment && parts.length > 1 && chosenRow && <p className="tw:m-0 tw:text-[11px] tw:normal-case tw:text-muted-foreground">Invoice {chosenRow.invoiceNo || '(no number)'} is of part {chosenRow.part + 1} of {parts.length}: {chosenPart.files.join(', ')}</p>}
        {shipment && <PapersLine invoice={chosenRow ? (shipment.invoices || [])[invoiceIndex] : null} others={shipment.otherPapers} />}
        {shipment && <ReadersLine reading={reading} />}
        {shipment && <ReadResult shipment={chosen} invoiceIndex={invoiceIndex} invoiceRows={invoiceRows} chosenKey={chosenRow ? chosenRow.key : ''} onChoose={setChosenKey} put={put} job={exportData} exporterMatch={exporterMatch} partiesState={partiesState} extraWarnings={extraWarnings} originRow={originRow} schemes={schemes} schemeForAll={schemeOnItems} setSchemeForAll={setSchemeForAll} isNfei={isNfei} places={places} dgftBranch={dgftBranch} onAskDgft={canAskDgft ? () => setIsDgftOpen(true) : null} />}
        {isDgftOpen && exporterMatch && (
          <ExporterDgftWindow
            iec={exporterMatch.option.taxId} name={exporterMatch.option.partyName} printed={shipment.exporter}
            savedBranches={parties.find((party) => party.id === exporterMatch.option.partyId)?.branches || []}
            onUse={(branch) => { setDgftBranch(branch); setIsDgftOpen(false); }} onClose={() => setIsDgftOpen(false)}
          />
        )}
      </div>
    </Modal>
  );
}
