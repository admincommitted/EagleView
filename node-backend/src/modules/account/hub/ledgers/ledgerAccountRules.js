// What the Ledger Account screen (as on iCAFFE) may save: the lists its boxes offer and the checks it runs on Save, on
// the opening balance entries and in its Party Address and Bank windows. No database here, so the checks can be run
// on their own.

export const PARTY_TYPES = [
  'Airline',
  'OtherIata',
  'SubAgent',
  'Shipper',
  'Consignee/Supplier',
  'Shipline',
  'TieUp',
  'OtherParty',
  'Vendor',
  'CFS',
];
export const CREDIT_MODES = ['Bill Date', 'End of Fortnight'];
export const MSME_ENTERPRISES = ['SMALL', 'MICRO', 'MEDIUM'];
export const MSME_ACTIVITIES = ['Service', 'Trader', 'Manufacture'];
export const DEDUCTEE_TYPES = ['Other', 'HUF'];
export const BUSINESS_TYPES = ['Customer', 'Shipper', 'Carrier', 'Agent', 'Consignee', 'Transporter', 'CHA', 'Others'];
export const GSTIN_TYPES = [
  'GSTIN',
  'Aadhar',
  'Passport',
  'Income Tax PAN',
  'TIN No',
  'VAT',
  'CST',
  'Sales Tax Registration No',
];
export const BANK_ACCOUNT_TYPES = ['Saving', 'Current', 'Cash Credit'];
// the lists a ledger keeps as text: each is checked and written as one piece
export const LIST_FIELDS = [
  'tdsExemptions',
  'creditLimits',
  'creditDaysByDivision',
  'businessTypes',
  'branchVisibility',
  'assetDetails',
  'bankDetails',
];

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const TAN = /^[A-Z]{4}[0-9]{5}[A-Z]$/;
const UDYAM = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_LENGTH = 15;
const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';
const isOn = (value) => value === true || value === 1 || value === '1' || value === 'true';
const text = (value) => (isBlank(value) ? '' : String(value).trim());
const tooLong = (value, max) => text(value).length > max;

/** Agreement with an MSME sets the credit days by itself: Yes = 45, No = 15. */
export const creditDaysOfAgreement = (agreement) => (agreement === 'Yes' ? 45 : agreement === 'No' ? 15 : null);

/** A list kept as text, read back as a list (an object for the windows that keep one). */
export function listOf(value, empty = []) {
  if (value && typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(value || 'null');
    return parsed && typeof parsed === 'object' ? parsed : empty;
  } catch {
    return empty;
  }
}

function exemptionProblem(rows) {
  if (!rows.length) return 'Exempt TDS: enter at least one row';
  const seen = new Set();
  for (const [index, row] of rows.entries()) {
    const at = 'Exempt TDS row ' + (index + 1) + ': ';
    if (!Number(row.tdsNatureId)) return at + 'select TDS Section';
    if (!isBlank(row.upperLimit) && Number(row.invoiceLimit) > Number(row.upperLimit))
      return at + 'Invoice Limit cannot be more than Upper Limit';
    if (isBlank(row.effectFrom) || isBlank(row.effectTo)) return at + 'enter Effect From and Effect To';
    if (String(row.effectFrom) > String(row.effectTo)) return at + 'Effect From cannot be after Effect To';
    if (tooLong(row.certNo, 25) || tooLong(row.remarks, 250)) return at + 'Cert No or Remarks is too long';
    if (seen.has(String(row.tdsNatureId))) return at + 'this TDS Section is already in the list';
    seen.add(String(row.tdsNatureId));
  }
  return null;
}

function creditLimitProblem(rows) {
  const companyWide = rows.filter((row) => isOn(row.companyWide));
  if (companyWide.length && rows.length > 1)
    return 'Credit Limit: a Company Wide limit cannot stand with branch limits';
  const seen = new Set();
  for (const row of rows) {
    if (!isOn(row.companyWide) && isBlank(row.branchCode)) return 'Credit Limit: select the Branch';
    if (!(Number(row.limit) >= 0)) return 'Credit Limit: enter the limit';
    const key = isOn(row.companyWide) ? '*' : String(row.branchCode);
    if (seen.has(key)) return 'Credit Limit: this branch is already in the list';
    seen.add(key);
  }
  return null;
}

/**
 * The one credit limit the credit reports go by: the Company Wide limit, or the branch limits added up (the two
 * cannot stand together, so the total covers both).
 */
export const creditLimitOf = (rows) =>
  Math.round(rows.reduce((total, row) => total + (Number(row.limit) || 0), 0) * 100) / 100;

/**
 * The first thing wrong with an account as the screen sends it, in the order of the boxes; nothing when it can be
 * saved. `isNew` is true for a new account, false for a change. (That a Personal A/c is made for a party picked from
 * the list is the screen's own rule: other screens also open accounts here.)
 */
export function ledgerAccountProblem(ledger, isNew = false) {
  // a request that changes only a few fields (a credit limit, a tick) is checked on what it carries
  const has = (key) => isNew || ledger[key] !== undefined;
  if (has('name') && isBlank(ledger.name)) return 'Enter Account Name';
  if (tooLong(ledger.name, 100)) return 'Account Name can be at most 100 characters';
  if (has('groupId') && !Number(ledger.groupId)) return 'Select Under Group from the list';
  if (!isBlank(ledger.accountCode) && !/^[A-Za-z0-9]{1,20}$/.test(text(ledger.accountCode)))
    return 'A/C Code can have up to 20 letters and digits only';
  if (isOn(ledger.isBlacklisted) && has('blacklistReason') && isBlank(ledger.blacklistReason))
    return 'Enter Reason for Blacklisting';
  if (tooLong(ledger.blacklistReason, 500)) return 'Reason for Blacklisting can be at most 500 characters';
  if (!isBlank(ledger.pan) && !PAN.test(text(ledger.pan).toUpperCase())) return 'PAN Number should be like AAAAA9999A';
  if (!isBlank(ledger.tan) && !TAN.test(text(ledger.tan).toUpperCase())) return 'TAN should be like AAAA99999A';
  if (isOn(ledger.isMsme) && has('msmeNo') && isBlank(ledger.msmeNo)) return 'Enter MSME No';
  if (!isBlank(ledger.msmeNo) && !UDYAM.test(text(ledger.msmeNo).toUpperCase()))
    return 'MSME No should be like UDYAM-XX-00-0000000';
  if (isOn(ledger.isTdsApplicable) && has('tdsNatureId') && !Number(ledger.tdsNatureId))
    return 'Apply TDS: select TDS Section';
  if (isOn(ledger.isTdsExempt) && has('tdsExemptions')) {
    const problem = exemptionProblem(listOf(ledger.tdsExemptions));
    if (problem) return problem;
  }
  return ledger.creditLimits === undefined ? null : creditLimitProblem(listOf(ledger.creditLimits));
}

/** One opening balance entry as it is saved, or the reason it is refused. With Foreign Curr. the amount is rate x FC amount. */
export function openingEntryOf(row, today) {
  const docNo = text(row.docNo);
  if (!docNo) return { problem: 'Enter Document No' };
  if (docNo.length > 25 || /\s/.test(docNo))
    return { problem: 'Document No can be at most 25 characters, without spaces' };
  const docDate = text(row.docDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(docDate)) return { problem: 'Enter Date' };
  if (docDate > today) return { problem: 'Date cannot be after today' };
  const isForeign = isOn(row.isForeign) ? 1 : 0;
  // a rate of zero counts as one
  const exRate = isForeign ? Number(row.exRate) || 1 : 1;
  const fcAmount = isForeign ? Number(row.fcAmount) || 0 : null;
  const amount = isForeign ? Math.round(exRate * fcAmount * 100) / 100 : Number(row.amount);
  if (!(amount > 0)) return { problem: 'Amount must be more than zero' };
  if (isForeign && isBlank(row.currency)) return { problem: 'Enter Currency' };
  return {
    entry: {
      docNo,
      docDate,
      dc: row.dc === 'Cr' ? 'Cr' : 'Dr',
      amount,
      isForeign,
      currency: isForeign ? text(row.currency).toUpperCase() : 'INR',
      exRate,
      fcAmount,
    },
  };
}

/** The net of the opening entries as the ledger keeps it: an amount and its side. */
export function netOpeningOf(entries) {
  const net = entries.reduce((sum, entry) => sum + (entry.dc === 'Cr' ? -1 : 1) * Number(entry.amount || 0), 0);
  return { openingBalance: Math.round(Math.abs(net) * 100) / 100, balanceType: net < 0 ? 'Cr' : 'Dr' };
}

/** The first thing wrong with a row of the Party Address window; nothing when it can be saved. */
export function addressProblem(row) {
  if (!(Number(row.srNo) >= 1 && Number(row.srNo) <= 999)) return 'Enter Sr No';
  if (isBlank(row.address)) return 'Enter Address 1';
  if (tooLong(row.address, 150) || tooLong(row.address2, 150)) return 'Address can be at most 150 characters';
  if (isBlank(row.city)) return 'Enter City';
  if (tooLong(row.city, 35)) return 'City can be at most 35 characters';
  if (!isBlank(row.pinCode) && !/^\d{1,10}$/.test(text(row.pinCode))) return 'Pin can have up to 10 digits';
  if (isBlank(row.country)) return 'Enter Country';
  for (const key of ['email', 'email2']) {
    if (!isBlank(row[key]) && (tooLong(row[key], 50) || !EMAIL.test(text(row[key])))) return 'EMail is not valid';
  }
  if ((row.gstinType || 'GSTIN') === 'GSTIN' && !isBlank(row.gstin)) {
    if (isBlank(row.gstStateCode)) return 'Select GST State';
    const gstin = text(row.gstin).toUpperCase();
    if (gstin.length !== GSTIN_LENGTH || !gstin.startsWith(String(row.gstStateCode).padStart(2, '0')))
      return 'GSTIN No must be 15 characters and start with the state code';
  } else if (tooLong(row.gstin, 20)) {
    return 'GSTIN No can be at most 20 characters';
  }
  return null;
}

/** The first thing wrong with a row of the Beneficiary Bank Account window; nothing when it can be saved. */
export function bankProblem(row) {
  if (!(Number(row.srNo) >= 1)) return 'Enter Sr No';
  if (isBlank(row.ifsc)) return 'Enter IFSC';
  if (!IFSC.test(text(row.ifsc).toUpperCase())) return 'IFSC should be 11 characters, like HDFC0001234';
  if (!BANK_ACCOUNT_TYPES.includes(row.accountType)) return 'Select A/C Type';
  if (isBlank(row.accountNo)) return 'Enter A/C No';
  if (isBlank(row.accountName)) return 'Enter Bene Name';
  if (tooLong(row.accountName, 70)) return 'Bene Name can be at most 70 characters';
  if (!isBlank(row.email) && !EMAIL.test(text(row.email))) return 'E-Mail is not valid';
  return null;
}
