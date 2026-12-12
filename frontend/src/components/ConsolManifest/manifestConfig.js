// Air consol manifest (CGM): the lists, the empty rows and the small sums the screen needs.

export const STATUS = {
  DRAFT: { label: 'Draft', variant: 'warning' },
  FILE_MADE: { label: 'File made', variant: 'info' },
  ACCEPTED: { label: 'Accepted', variant: 'success' },
  REJECTED: { label: 'Rejected', variant: 'danger' },
  DELETED: { label: 'Deleted at customs', variant: 'neutral' },
};
export const statusOf = (status) => STATUS[status] || { label: status || '-', variant: 'neutral' };

export const LIST_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'FILE_MADE', label: 'File made' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
];

export const SHIPMENT_TYPE_OPTIONS = [
  { value: 'T', label: 'T - Total' },
  { value: 'P', label: 'P - Part shipment' },
  { value: 'S', label: 'S - Split shipment' },
];

export const FILE_KIND = { F: 'Fresh', S: 'Supplementary', A: 'Amendment', D: 'Delete' };
export const RESULT = {
  WAITING: { label: 'Waiting for reply', variant: 'info' },
  ACCEPTED: { label: 'Accepted', variant: 'success' },
  REJECTED: { label: 'Rejected', variant: 'danger' },
};

export const EMPTY_MANIFEST = {
  customHouse: '', consolAgentId: '', icegateId: '', mawbNo: '', mawbDate: '', flightNo: '', flightOriginDate: '',
  originPort: '', destinationPort: '', shipmentType: 'T', totalPackages: '', grossWeight: '', itemDescription: 'CONSOL',
  igmNo: '', igmDate: '', remarks: '',
};
export const MASTER_FIELDS = Object.keys(EMPTY_MANIFEST);

let nextRowKey = 1;
// rowKey tells the lines of the grid apart before they are saved (a new line has no id yet)
export const newHouse = (values = {}) => ({
  rowKey: 'new' + nextRowKey++, hawbNo: '', hawbDate: '', originPort: '', destinationPort: '', shipmentType: 'T',
  totalPackages: '', grossWeight: '', itemDescription: '', docketId: null, docketNo: '', state: 'NEW', ...values,
});
export const withRowKey = (house) => ({ ...house, rowKey: house.rowKey || 'id' + house.id });

const blankToEmpty = (value) => (value === null || value === undefined ? '' : value);
/** A manifest as the server sent it -> the values of the boxes (no nulls) and the house lines. */
export const toForm = (manifest) => ({
  master: Object.fromEntries(MASTER_FIELDS.map((field) => [field, blankToEmpty(manifest?.[field] ?? EMPTY_MANIFEST[field])])),
  houses: (manifest?.houses || []).map((house) => withRowKey(Object.fromEntries(Object.entries(house).map(([key, value]) => [key, blankToEmpty(value)])))),
});

/** What is sent to the server: the boxes and the lines, without the grid's own row keys. */
export const toPayload = (master, houses) => ({
  ...master,
  houses: houses.map(({ rowKey, ...house }) => house), // eslint-disable-line no-unused-vars
});

export const digitsOf = (value) => String(value || '').replace(/[\s-]/g, '');
/** 17612345675 -> 176-12345675 (as people read it); anything else is shown as typed. */
export const mawbText = (value) => {
  const digits = digitsOf(value);
  return /^\d{11}$/.test(digits) ? `${digits.slice(0, 3)}-${digits.slice(3)}` : String(value || '');
};
/** '' when the MAWB number is good, else what is wrong (11 digits; the last is the 7 before it modulo 7). */
export const mawbHint = (value) => {
  const digits = digitsOf(value);
  if (!digits) return '';
  if (!/^\d{11}$/.test(digits)) return 'An MAWB number has 11 digits';
  const checkDigit = Number(digits.slice(3, 10)) % 7;
  return checkDigit === Number(digits[10]) ? '' : `Wrong check digit: it should end in ${checkDigit}`;
};

const numberOf = (value) => (String(value ?? '').trim() === '' ? 0 : Number(value) || 0);
/** The live house lines added up, next to what the MAWB says. */
export function totalsOf(master, houses) {
  const live = houses.filter((house) => house.state !== 'DELETED');
  const housePackages = live.reduce((sum, house) => sum + numberOf(house.totalPackages), 0);
  const houseWeight = live.reduce((sum, house) => sum + numberOf(house.grossWeight), 0);
  const masterPackages = numberOf(master.totalPackages);
  const masterWeight = numberOf(master.grossWeight);
  const weightGap = masterWeight > 0 ? (Math.abs(masterWeight - houseWeight) / masterWeight) * 100 : 0;
  return { lines: live.length, housePackages, houseWeight, masterPackages, masterWeight, weightGap, packagesMatch: masterPackages === housePackages };
}

export const whenText = (value) => {
  const when = new Date(value);
  return Number.isNaN(when.getTime()) ? String(value || '-') : when.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
/** 2026-12-10 -> 10-12-2026 */
export const dayText = (value) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : String(value || '');
};
