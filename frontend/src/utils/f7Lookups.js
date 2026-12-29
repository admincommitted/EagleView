// The F7 help of a box, as iCAFFE's Shipping Bill screen gives it: F7 opens a list to pick from, and the line picked
// fills the box (and the boxes that go with it). Here are the lines of each list and what a picked line fills, kept
// free of the screen so the tests can run them. The lists come from the Party Master and from the job itself.

const text = (value) => String(value ?? '').trim();
const isSame = (one, other) => text(one) !== '' && text(one).toUpperCase() === text(other).toUpperCase();
const cut = (value, max) => text(value).slice(0, max);

/** F7 on the STR item code: there is no list to open - iCAFFE's STR directory has no entry either. */
export const STR_DIRECTORY_EMPTY = 'The STR directory has no entry (iCAFFE\'s list is empty too) - type the item code of the STR directory.';

/** Is this key press the help key? */
export const isF7 = (event) => Boolean(event) && event.key === 'F7';

/** The party a box speaks of: by its id, else by its IEC, else by its name. */
export function partyOf(parties, { id, iec, name } = {}) {
  const list = (Array.isArray(parties) ? parties : []).filter(Boolean);
  return (text(id) && list.find((party) => String(party.id) === text(id)))
    || (text(iec) && list.find((party) => isSame(party.taxId, iec)))
    || (text(name) && list.find((party) => isSame(party.name, name)))
    || null;
}

/** The addresses of a party, one line for every branch; a party without branches has its own address. */
export function partyAddressRows(party) {
  if (!party) return [];
  const branches = Array.isArray(party.branches) && party.branches.length
    ? party.branches
    : [{ address1: party.street, city: party.city, state: party.stateProvince, pinCode: party.zipPostcode }];
  return branches
    .filter(Boolean)
    .map((branch, index) => ({
      id: 'address-' + index,
      branchSrNo: text(branch.branchSrNo),
      address1: text(branch.address1),
      address2: text(branch.address2),
      city: text(branch.city),
      state: text(branch.state),
      pinCode: text(branch.pinCode),
      country: text(party.countryCode),
      gstin: text(branch.gstin || branch.regNo),
      ctxType: text(branch.ctxType),
      branch,
    }))
    .filter((row) => row.address1 || row.city);
}

/** The drawback accounts of the exporter: DBK ACCOUNT, AD CODE, BANK NAME, IFSC CODE. */
export function drawbackAccountRows(party) {
  return (Array.isArray(party?.drawbackAccounts) ? party.drawbackAccounts : [])
    .filter(Boolean)
    .map((account, index) => ({ id: 'account-' + index, accountNo: text(account.accountNo), adCode: text(account.adCode), bankName: text(account.bankName), ifscCode: text(account.ifscCode) }))
    .filter((row) => row.accountNo);
}

/** Drawback A/C No: the account picked, and its IFSC code with it (iCAFFE fills the two). */
export const drawbackAccountFields = (row) => ({ drawbackAcNo: row.accountNo, ifscCd: row.ifscCode });

/**
 * Consignee Address 1: the address picked goes into the four lines the way a picked consignee does (city on line 3,
 * state on line 4), and the country of the party with it when the master has one.
 */
export function consigneeAddressFields(row, countryName) {
  const fields = { consigneeAddress1: row.address1, consigneeAddress2: row.address2, consigneeAddress3: row.city, consigneeAddress4: row.state, consigneeCity: row.city };
  return row.country ? { ...fields, consigneeCountry: text(countryName) || row.country, consigneeCountryCode: row.country } : fields;
}

/** SubAgent Address: the address picked, on one line. */
export const subAgentAddressText = (row) => [row.address1, row.address2, row.city, row.state, row.pinCode, row.country].filter(Boolean).join(', ');

/** The address of the issuing party or of the beneficiary of a document: two lines, city and pin. */
export const documentAddressFields = (prefix, row) => ({
  [prefix + 'Address1']: cut(row.address1, 70).toUpperCase(),
  [prefix + 'Address2']: cut(row.address2, 70).toUpperCase(),
  [prefix + 'City']: cut(row.city, 35).toUpperCase(),
  [prefix + 'Pin']: cut(row.pinCode, 10),
});

/**
 * The documents a new document can be taken from (F7 on IRN or Doc. Ref. No.): every document of the job that has
 * an IRN, once. `matches` finds by IRN / DRN / reference or by the file name, as iCAFFE's two "Find By" choices.
 */
export function documentRows(documents) {
  const seen = new Set();
  return (Array.isArray(documents) ? documents : [])
    .filter((doc) => doc && text(doc.irn))
    .filter((doc) => {
      const key = text(doc.irn) + '|' + text(doc.docCode).toUpperCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((doc, index) => ({
      id: 'doc-' + index, jobNo: text(doc.jobNo), irn: text(doc.irn), drn: text(doc.drn), refNo: text(doc.refNo), docCode: text(doc.docCode), fileName: text(doc.fileName),
      issuerName: text(doc.issuerName), beneficiaryName: text(doc.beneficiaryName), docFor: text(doc.docFor), doc,
    }));
}
export const documentMatches = (row, typed) => [row.irn, row.drn, row.refNo, row.fileName].some((value) => value.toUpperCase().includes(text(typed).toUpperCase()));
