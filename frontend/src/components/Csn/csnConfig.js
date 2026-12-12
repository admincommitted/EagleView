// SCMTR CSN: the lists of the screen, the empty forms and the small sums. The codes are those of ICEGATE's sea
// manifest message guide (version 1.6); the server checks a CSN against the same guide before it makes a file.

export const STATUS = {
  DRAFT: { label: 'Draft', variant: 'warning' },
  FILE_MADE: { label: 'File made', variant: 'info' },
  SENT: { label: 'Sent to ICEGATE', variant: 'info' },
  ACCEPTED: { label: 'Accepted', variant: 'success' },
  REJECTED: { label: 'Rejected', variant: 'danger' },
};
export const statusOf = (status) => STATUS[status] || { label: status || '-', variant: 'neutral' };

export const LIST_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'FILE_MADE', label: 'File made' },
  { value: 'SENT', label: 'Sent' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
];

const options = (map) => Object.entries(map).map(([value, label]) => ({ value, label: `${value} - ${label}` }));

export const DIRECTION_OPTIONS = [
  { value: 'IMPORT', label: 'Import (cargo arriving, SCE)' },
  { value: 'EXPORT', label: 'Export (cargo leaving, SCX)' },
];
export const SUBMITTER_TYPE_OPTIONS = options({ ANC: 'Consolidator / forwarder', ASA: 'Shipping agent', ASC: 'Sea carrier' });
export const TRANSPORT_MEANS_OPTIONS = options({ 10: 'IMO vessel', 11: 'Vessel without IMO number' });
export const CARGO_TYPE_OPTIONS = options({ IM: 'Import', EX: 'Export', TR: 'Transit', CG: 'Coastal goods' });
export const CARGO_MOVEMENT_OPTIONS = options({
  LC: 'Local clearance',
  TI: 'Transhipment within India',
  TC: 'Transhipment to another country',
  DT: 'Domestic transit',
  FT: 'Foreign transit',
});
export const ITEM_TYPE_OPTIONS = options({ OT: 'Other cargo', GC: 'Government cargo', UB: 'Unaccompanied baggage' });
export const CARGO_NATURE_OPTIONS = options({ C: 'Containerised', P: 'Packaged', CP: 'Part containerised', LB: 'Liquid bulk', DB: 'Dry bulk' });
export const PREVIOUS_DECLARATION_OPTIONS = options({
  N: 'None',
  Y: 'Declared earlier (CIN known)',
  C: 'By an earlier CSN',
  S: 'One shipping bill',
  B: 'Several shipping bills',
});
export const MASTER_CONSOLIDATED_OPTIONS = options({ C: 'Consolidated', S: 'Straight BL' });
export const CIN_TYPE_OPTIONS = ['PCIN', 'MCIN', 'CSN'];
export const PARTY_CODE_TYPE_OPTIONS = options({ IEC: 'Importer Exporter Code', PAN: 'PAN', GSN: 'GSTIN', GSD: 'GSTIN of a diplomat', GSG: 'GSTIN of government' });
export const EQUIPMENT_TYPE_OPTIONS = options({ CN: 'Container', BB: 'Break bulk', CH: 'Chassis', TE: 'Trailer', B: 'Bonded truck', W: 'Wagon' });
export const LOAD_STATUS_OPTIONS = ['FCL', 'LCL', 'EMP'];
export const SEAL_TYPE_OPTIONS = ['BTSL', 'ESEAL'];
export const YES_NO_OPTIONS = ['N', 'Y'];
export const TRANSPORT_MODE_OPTIONS = options({ 1: 'Sea', 2: 'Rail', 3: 'Road', 4: 'Air' });
export const WEIGHT_UNIT_OPTIONS = ['KGS', 'MTS'];
export const VOLUME_UNIT_OPTIONS = ['LTR', 'USG'];
export const FILE_KIND = { F: 'Fresh', A: 'Amendment' };
export const RESULT = {
  WAITING: { label: 'Waiting for reply', variant: 'info' },
  ACCEPTED: { label: 'Accepted', variant: 'success' },
  REJECTED: { label: 'Rejected', variant: 'danger' },
};
export const BL_STATE = {
  NEW: { label: 'Not filed', variant: 'warning' },
  FILED: { label: 'Filed', variant: 'success' },
  DELETED: { label: 'Deleted', variant: 'neutral' },
};

export const EMPTY_JOB = {
  direction: 'IMPORT', customHouse: '', icegateId: '', submitterType: 'ANC', submitterCode: '', authPan: '', vesselName: '',
  vesselImo: '', transportMeansType: '10', voyageNo: '', conveyanceRef: '', csnNo: '', csnDate: '', remarks: '',
};
export const JOB_FIELDS = Object.keys(EMPTY_JOB);

const EMPTY_PARTY = { name: '', code: '', codeType: '', street: '', city: '', stateName: '', stateCode: '', country: '', postCode: '' };
const emptyDetails = (consolidatorPan = '') => ({
  consolidatorPan,
  prev: { cinTyp: '', mcinPcin: '', csnNmbr: '', csnDt: '', csnSiteId: '', csnSbmtdTyp: '', csnSbmtdBy: '', csnRptngTyp: '' },
  loc: { firstPrtOfEntry: '', destPrt: '', nxtPrtOfUnlading: '', itemTyp: 'OT', natrOfCrgo: 'C' },
  trnshpr: { trnshprCd: '', trnshprBond: '' },
  doc: {
    prtOfAcptCdd: '', prtOfAcptName: '', prtOfReceiptCdd: '', prtOfReceiptName: '', goodsDesc: '',
    consignor: { ...EMPTY_PARTY }, consignee: { ...EMPTY_PARTY }, notify: { ...EMPTY_PARTY },
  },
  msr: { typsOfPkgs: 'PKG', marks: '', unitOfWeight: 'KGS', netWeight: '', grossVolume: '', unitOfVolume: '', invoiceValue: '', currency: '' },
  items: [],
  containers: [],
  itinerary: [],
});

let nextRowKey = 1;
const newKey = () => 'new' + nextRowKey++;

// a BL from the server or the dockets on top of the blank shape: every box of the editor then has its place
function mergeDetails(details = {}, consolidatorPan) {
  const blankDetails = emptyDetails(consolidatorPan);
  const doc = details.doc || {};
  return {
    ...blankDetails,
    ...details,
    consolidatorPan: details.consolidatorPan || consolidatorPan || '',
    prev: { ...blankDetails.prev, ...details.prev },
    loc: { ...blankDetails.loc, ...details.loc },
    trnshpr: { ...blankDetails.trnshpr, ...details.trnshpr },
    msr: { ...blankDetails.msr, ...details.msr },
    doc: {
      ...blankDetails.doc,
      ...doc,
      consignor: { ...EMPTY_PARTY, ...doc.consignor },
      consignee: { ...EMPTY_PARTY, ...doc.consignee },
      notify: { ...EMPTY_PARTY, ...doc.notify },
    },
    items: details.items || [],
    containers: details.containers || [],
    itinerary: details.itinerary || [],
  };
}

const blankToEmpty = (value) => (value === null || value === undefined ? '' : value);

/** A BL as the screen holds it. direction decides what a new one starts with; consolidatorPan is the company PAN. */
export function blForScreen(bl = {}, { level = 'M', direction = 'IMPORT', consolidatorPan = '' } = {}) {
  const isImport = direction !== 'EXPORT';
  const isHouse = (bl.level || level) === 'H';
  const starting = {
    level: isHouse ? 'H' : 'M', blNo: '', blDate: '', consolidated: isHouse ? 'H' : 'C', prevDec: isHouse && !isImport ? 'S' : 'N',
    typOfCrgo: isImport ? 'IM' : 'EX', crgoMvmt: isImport ? 'LC' : '', packages: '', grossWeight: '', docketId: null, docketNo: '',
    cin: '', state: 'NEW', needsAmend: false, toDelete: false,
  };
  const merged = { ...starting, ...Object.fromEntries(Object.entries(bl).map(([key, value]) => [key, key === 'docketId' ? value : blankToEmpty(value)])) };
  return {
    ...merged,
    rowKey: bl.rowKey || (bl.id ? 'id' + bl.id : newKey()),
    details: mergeDetails(bl.details, consolidatorPan),
    ...(isHouse ? {} : { houses: (bl.houses || []).map((house) => blForScreen(house, { level: 'H', direction, consolidatorPan })) }),
  };
}

/** A CSN as the server sent it -> the boxes of the header (no nulls) and its BLs. */
export const toForm = (job, consolidatorPan) => ({
  header: Object.fromEntries(JOB_FIELDS.map((field) => [field, blankToEmpty(job?.[field] ?? EMPTY_JOB[field])])),
  masters: (job?.masters || []).map((master) => blForScreen(master, { direction: job?.direction, consolidatorPan })),
});

const withoutRowKey = ({ rowKey, ...bl }) => bl; // eslint-disable-line no-unused-vars
/** What is sent to the server: the header and the BLs, without the screen's own row keys. */
export const toPayload = (header, masters, extra = {}) => ({
  ...header,
  ...extra,
  masters: masters.map((master) => ({ ...withoutRowKey(master), houses: (master.houses || []).map(withoutRowKey) })),
});

const numberOf = (value) => (Number.isNaN(Number(value)) ? 0 : Number(value));
const living = (bls) => (bls || []).filter((bl) => bl.state !== 'DELETED' && !bl.toDelete);
/** Packages and weight of a master BL against the sum of its house BLs (deleted and to-be-deleted houses left out). */
export function totalsOf(master) {
  const houses = living(master?.houses);
  const housePackages = houses.reduce((total, house) => total + numberOf(house.packages), 0);
  return {
    houseCount: houses.length,
    masterPackages: numberOf(master?.packages),
    housePackages,
    packagesMatch: !houses.length || numberOf(master?.packages) === housePackages,
    houseWeight: Number(houses.reduce((total, house) => total + numberOf(house.grossWeight), 0).toFixed(3)),
  };
}

const pad = (number) => String(number).padStart(2, '0');
/** 2026-12-10T14:05:00Z -> 10-12-2026 19:35 (local time). */
export function whenText(value) {
  const moment = new Date(value);
  if (!value || Number.isNaN(moment.getTime())) return '';
  return `${pad(moment.getDate())}-${pad(moment.getMonth() + 1)}-${moment.getFullYear()} ${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
}
/** 2026-12-10 -> 10-12-2026. */
export const dayText = (value) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : String(value || '');
};
