// The boxes, lists and screen-side checks of Ledger Account, in the order the iCAFFE screen has them. A box is
// { key, label, type, options, required, max (length), dec [digits, decimals], digits, upper, def } - the same shape the
// other accounting masters use.
import { STATES } from './mastersData';

export const PARTY_TYPES = ['Airline', 'OtherIata', 'SubAgent', 'Shipper', 'Consignee/Supplier', 'Shipline', 'TieUp', 'OtherParty', 'Vendor', 'CFS'];
export const CREDIT_MODES = ['Bill Date', 'End of Fortnight'];
export const MSME_ENTERPRISES = ['SMALL', 'MICRO', 'MEDIUM'];
export const MSME_ACTIVITIES = ['Service', 'Trader', 'Manufacture'];
export const DEDUCTEE_TYPES = ['Other', 'HUF'];
export const BUSINESS_TYPES = ['Customer', 'Shipper', 'Carrier', 'Agent', 'Consignee', 'Transporter', 'CHA', 'Others'];
export const GROUP_TYPE_NAME = { Assets: 'Asset', Liabilities: 'Liabilities', Income: 'Income', Expenses: 'Expense' };
export const DIVISIONS = ['Export Air', 'Export Sea', 'Import Air', 'Import Sea'];
const GSTIN_TYPES = ['GSTIN', 'Aadhar', 'Passport', 'Income Tax PAN', 'TIN No', 'VAT', 'CST', 'Sales Tax Registration No'];
const BANK_ACCOUNT_TYPES = ['Saving', 'Current', 'Cash Credit'];
const STATE_NAMES = STATES.map(([, name]) => name);
const GST_STATES = STATES.map(([code, name]) => ({ value: code, label: code + ' - ' + name }));

export const TICK_BOXES = [
  { key: 'isUnregistered', label: 'Un-registered Party', type: 'bool' },
  { key: 'isBlacklisted', label: 'Blacklist Party', type: 'bool' },
  { key: 'isComposite', label: 'Composit GST', type: 'bool' },
  { key: 'isFixedDeposit', label: 'Fixed Deposit', type: 'bool' },
];
// shown for asset groups only
export const ASSET_RATE_BOXES = [
  { key: 'depRateIt', label: 'Dep. Rate (IT)', type: 'number', dec: [5, 2] },
  { key: 'depRateCo', label: 'Dep. Rate (CO)', type: 'number', dec: [5, 2] },
  { key: 'assetLifeCo', label: 'Asset Life (CO)', type: 'number', dec: [5, 2] },
  { key: 'assetLifeAs6', label: 'Asset Life (AS6)', type: 'number', dec: [5, 2] },
];
export const MSME_BOXES = [
  { key: 'msmeNo', label: 'MSME No', type: 'text', max: 19, upper: true },
  { key: 'msmeType', label: 'Enterprise', type: 'select', options: MSME_ENTERPRISES },
  { key: 'msmeAgreement', label: 'Agreement', type: 'select', options: ['Yes', 'No'] },
  { key: 'msmeActivity', label: 'Activity', type: 'select', options: MSME_ACTIVITIES },
];

export const OPENING_BOXES = [
  { key: 'isForeign', label: 'Foreign Curr.', type: 'bool' },
  { key: 'docNo', label: 'Document No', type: 'text', max: 25, required: true },
  { key: 'docDate', label: 'Date', type: 'date', required: true },
  { key: 'currency', label: 'Currency', type: 'text', max: 3, upper: true, def: 'INR' },
  { key: 'exRate', label: 'Exchange Rate', type: 'number', dec: [9, 6], def: 1 },
  { key: 'fcAmount', label: 'FC Amount', type: 'number', dec: [11, 2] },
  { key: 'amount', label: 'Amount', type: 'number', dec: [13, 2] },
  { key: 'dc', label: 'Dr / Cr', type: 'select', options: ['Dr', 'Cr'], required: true, def: 'Dr' },
];
export const OPENING_COLUMNS = [['docNo', 'Document No'], ['docDate', 'Date'], ['currency', 'Currency'], ['exRate', 'Exchange Rate'], ['fcAmount', 'FC Amount'], ['amount', 'Amount'], ['dc', 'Dr / Cr']];

export const EXEMPTION_GRID = {
  key: 'tdsExemptions', label: 'Exempt TDS', type: 'rows',
  cols: [
    { key: 'tdsNatureId', label: 'TDS Section', type: 'tdsnature', required: true },
    { key: 'upperLimit', label: 'Upper Limit', type: 'number', dec: [11, 2] },
    { key: 'invoiceLimit', label: 'Invoice Limit', type: 'number', dec: [11, 2] },
    { key: 'rate', label: 'TDS Rate', type: 'number', dec: [5, 2] },
    { key: 'certNo', label: 'Cert No', type: 'text', max: 25 },
    { key: 'effectFrom', label: 'Effect From', type: 'date', required: true },
    { key: 'effectTo', label: 'Effect To', type: 'date', required: true },
    { key: 'remarks', label: 'Remarks', type: 'text', max: 250 },
  ],
};

export const ADDRESS_BOXES = [
  { key: 'srNo', label: 'Sr No', type: 'number', dec: [3, 0], required: true },
  { key: 'isDefault', label: 'Default', type: 'bool' },
  { key: 'address', label: 'Address 1', type: 'text', max: 150, required: true },
  { key: 'address2', label: 'Address 2', type: 'text', max: 150 },
  { key: 'city', label: 'City', type: 'text', max: 35, required: true },
  { key: 'pinCode', label: 'Pin', type: 'text', max: 10, digits: true },
  { key: 'state', label: 'State', type: 'select', options: STATE_NAMES },
  { key: 'country', label: 'Country', type: 'text', max: 50, required: true, def: 'India' },
  { key: 'phone', label: 'Phone', type: 'text', max: 100 },
  { key: 'fax1', label: 'Fax 1', type: 'text', max: 30 },
  { key: 'fax2', label: 'Fax 2', type: 'text', max: 30 },
  { key: 'email', label: 'EMail 1', type: 'text', max: 50 },
  { key: 'email2', label: 'EMail 2', type: 'text', max: 50 },
  { key: 'contactPerson', label: 'Contact Person', type: 'text', max: 100 },
  { key: 'tan', label: 'Party TAN', type: 'text', max: 25, upper: true },
  { key: 'mobile', label: 'Mobile', type: 'text', max: 30 },
  { key: 'website', label: 'Web Site', type: 'text', max: 50 },
  { key: 'unlocCode', label: 'UNLOC', type: 'text', max: 5, upper: true },
  { key: 'gstinType', label: 'GSTIN Type', type: 'select', options: GSTIN_TYPES, required: true, def: 'GSTIN' },
  { key: 'gstStateCode', label: 'GST State', type: 'select', options: GST_STATES },
  { key: 'gstin', label: 'GSTIN No', type: 'text', max: 20, upper: true },
  { key: 'isSez', label: 'Sez', type: 'bool' },
  { key: 'isGstExempt', label: 'GST Exempted', type: 'bool' },
];
export const ADDRESS_COLUMNS = [['srNo', 'Sr No'], ['address', 'Address 1'], ['city', 'City'], ['state', 'State'], ['gstin', 'GSTIN No'], ['contactPerson', 'Contact Person'], ['isDefault', 'Default']];

export const BANK_BOXES = [
  { key: 'srNo', label: 'Sr No', type: 'number', dec: [3, 0], required: true },
  { key: 'isDefault', label: 'Default', type: 'bool' },
  { key: 'ifsc', label: 'IFSC', type: 'text', max: 11, upper: true, required: true },
  { key: 'accountType', label: 'A/C Type', type: 'select', options: BANK_ACCOUNT_TYPES, required: true },
  { key: 'accountNo', label: 'A/C No', type: 'text', max: 40, required: true },
  { key: 'accountName', label: 'Bene Name', type: 'text', max: 70, required: true },
  { key: 'vendorCode', label: 'Vendor Code', type: 'text', max: 15 },
  { key: 'branch', label: 'Branch', type: 'text', max: 40 },
  { key: 'bankName', label: 'Bank', type: 'text', max: 70 },
  { key: 'bankCity', label: 'Bank City', type: 'text', max: 40 },
  { key: 'email', label: 'E-Mail', type: 'text', max: 50 },
  { key: 'mailAddress', label: 'Mail Address', type: 'text', max: 160 },
];
export const BANK_COLUMNS = [['srNo', 'Sr No'], ['bankName', 'Bank'], ['accountName', 'Bene Name'], ['accountNo', 'A/C No'], ['ifsc', 'IFSC'], ['accountType', 'A/C Type'], ['isDefault', 'Default']];

export const ASSET_GRID = {
  key: 'assetDetails', label: 'Asset Details', type: 'rows',
  cols: [
    { key: 'itemId', label: 'Item ID', type: 'text', max: 20 },
    { key: 'itemDesc', label: 'Item Desc', type: 'text', max: 100, required: true },
    { key: 'purchaseDate', label: 'Purchase Date', type: 'date' },
    { key: 'unit', label: 'Unit', type: 'text', max: 10 },
    { key: 'qty', label: 'Qty', type: 'number', dec: [9, 2] },
    { key: 'rate', label: 'Rate', type: 'number', dec: [13, 2] },
    { key: 'purchaseAmount', label: 'Purchase Amount', type: 'number', dec: [13, 2] },
    { key: 'salvaged', label: 'Salvaged', type: 'number', dec: [13, 2] },
    { key: 'lifeAs6', label: 'Life as per AS6', type: 'number', dec: [5, 2] },
    { key: 'lifeCoAct', label: 'Life as per Companies Act', type: 'number', dec: [5, 2] },
    { key: 'depRate', label: 'Rate of Dep', type: 'number', dec: [5, 2] },
    { key: 'status', label: 'Status', type: 'select', options: ['InUse', 'condemned'] },
    { key: 'putToUseDate', label: 'Put-to-use Date', type: 'date' },
    { key: 'location', label: 'Location', type: 'text', max: 50 },
    { key: 'usedBy', label: 'Used By', type: 'text', max: 50 },
  ],
};
export const BANK_DETAIL_BOXES = [
  { key: 'street1', label: 'Street 1', type: 'text', max: 100 },
  { key: 'street2', label: 'Street 2', type: 'text', max: 100 },
  { key: 'city', label: 'City', type: 'text', max: 35 },
  { key: 'pin', label: 'Pin', type: 'text', max: 10, digits: true },
  { key: 'phone', label: 'Phone', type: 'text', max: 30 },
  { key: 'fax', label: 'Fax', type: 'text', max: 30 },
  { key: 'companyAccountNo', label: 'Company Account No', type: 'text', max: 20 },
  { key: 'swift', label: 'Swift', type: 'text', max: 11, upper: true },
  { key: 'ifsc', label: 'IFSC', type: 'text', max: 11, upper: true },
  { key: 'micr', label: 'MICR', type: 'text', max: 9, digits: true },
  { key: 'state', label: 'State', type: 'select', options: STATE_NAMES, required: true },
  { key: 'gstin', label: 'GSTIN', type: 'text', max: 15, upper: true, required: true },
  { key: 'clientName', label: 'Client Name', type: 'text', max: 100 },
  { key: 'clientEmail', label: 'Email', type: 'text', max: 50 },
];

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const TAN = /^[A-Z]{4}[0-9]{5}[A-Z]$/;
const UDYAM = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
const isBlank = (value) => value === '' || value === null || value === undefined;
const isOn = (value) => Boolean(Number(value));
const upper = (value) => String(value || '').trim().toUpperCase();

// the Account Type a party of the party master starts with, by the first of its ticks that is on
const PARTY_FLAG_TYPES = [['isShipline', 'Shipline'], ['isIataAgent', 'OtherIata'], ['isSubAgent', 'SubAgent'], ['isShipper', 'Shipper'], ['isConsignee', 'Consignee/Supplier'], ['isBuyer', 'Consignee/Supplier']];
export const partyTypeOf = (party) => (PARTY_FLAG_TYPES.find(([flag]) => party && party[flag]) || [null, 'OtherParty'])[1];

/**
 * Personal A/c or Ledger A/c. An account made before the choice was kept counts as a Personal A/c when it belongs to a
 * party or sits under Sundry Debtors / Creditors, and as a Ledger A/c otherwise.
 */
export const accountKindOf = (form, isPartyGroup) => form.accountType || (form.id && !form.partyId && !isPartyGroup ? 'Ledger' : 'Personal');

/** Agreement with an MSME sets the credit days by itself: Yes = 45, No = 15. */
export const creditDaysOfAgreement = (agreement) => (agreement === 'Yes' ? 45 : agreement === 'No' ? 15 : null);

/** The first thing that stops Save / Modify, in the order of the boxes. */
export function ledgerScreenProblem(form) {
  const isNewPersonal = form.accountType !== 'Ledger' && !form.id;
  if (isNewPersonal && !form.partyId) return 'Select Party from the list';
  if (isNewPersonal && !form.partyType) return 'Select Account Type';
  if (!String(form.name || '').trim()) return 'Enter Account Name';
  if (!form.groupId) return 'Select Under Group from the list';
  if (!isBlank(form.accountCode) && !/^[A-Za-z0-9]+$/.test(form.accountCode)) return 'A/C Code can have letters and digits only';
  if (isOn(form.isBlacklisted) && !String(form.blacklistReason || '').trim()) return 'Enter Reason for Blacklisting';
  if (!isBlank(form.pan) && !PAN.test(upper(form.pan))) return 'PAN Number should be like AAAAA9999A';
  if (!isBlank(form.tan) && !TAN.test(upper(form.tan))) return 'TAN should be like AAAA99999A';
  if (isOn(form.isMsme) && isBlank(form.msmeNo)) return 'Enter MSME No';
  if (!isBlank(form.msmeNo) && !UDYAM.test(upper(form.msmeNo))) return 'MSME No should be like UDYAM-XX-00-0000000';
  if (isOn(form.isTdsApplicable) && !form.tdsNatureId) return 'Apply TDS: select TDS Section';
  if (isOn(form.isTdsExempt) && !(form.tdsExemptions || []).length) return 'Exempt TDS: enter at least one row';
  return '';
}

/** What the opening balance entries add up to, as "1,000.00 Dr". */
export function netOpening(entries) {
  const net = (entries || []).reduce((sum, entry) => sum + (entry.dc === 'Cr' ? -1 : 1) * Number(entry.amount || 0), 0);
  return { amount: Math.abs(net), side: net < 0 ? 'Cr' : 'Dr' };
}
