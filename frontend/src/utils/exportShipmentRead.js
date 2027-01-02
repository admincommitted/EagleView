// What the AI read from the papers of one export shipment (POST /ai-extractor/extract-shipment), turned into what
// the Export screen holds. Only boxes that are still empty are filled; a box the operator typed is never replaced.
// Parties, ports and countries are picked from their masters, so they are only shown for the operator to choose.

const PLAIN_CHARACTERS = { '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"', '\u2013': '-', '\u2014': '-', '\u00A0': ' ' };
import { rodtepFlagFor } from './exportSchemeParts.js';
import { commissionBasisFor, contractFromTerms } from './exportFob.js';
import { MARKS_TEXTS } from './exportMarks.js';

const plain = (value) => String(value ?? '').replace(/[\u2018\u2019\u201C\u201D\u2013\u2014\u00A0]/g, (character) => PLAIN_CHARACTERS[character]).replace(/\s+/g, ' ').trim();
const capitals = (value) => plain(value).toUpperCase();
const numberOf = (value) => {
  const number = parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(number) ? number : 0;
};
const figure = (value, decimals) => {
  const number = numberOf(value);
  return number ? String(Number(number.toFixed(decimals))) : '';
};
const isBlank = (value) => value === undefined || value === null || String(value).trim() === '' || numberOf(value) === 0 && /^[\d.\s]*$/.test(String(value));

/**
 * The rate to put on an item read from the papers. The job works an item's value out as quantity x rate; a rate
 * printed with more decimals than its amount (11.4203 x 15 = 171.3045, printed as 171.30) gives a value a few paise
 * off, and the items stop adding up to the invoice. So the rate is the one that gives the printed amount exactly -
 * 171.30 / 15 = 11.42 - when there is one; else the printed rate stays.
 */
export function rateForAmount(qty, printedRate, amount) {
  const quantity = numberOf(qty);
  const rate = numberOf(printedRate);
  const printed = Math.round(numberOf(amount) * 100) / 100;
  if (!(quantity > 0) || !(printed > 0)) return rate;
  if (Math.abs(quantity * rate - printed) < 0.00005) return rate;
  const exact = Math.round((printed / quantity) * 100000) / 100000;
  return Math.abs(quantity * exact - printed) < 0.005 ? exact : rate;
}

export const IGST_STATUS_OF_CODE = { P: 'Export Against Payment (P)', LUT: 'Export Under Bond (LUT)', NA: 'Not Applicable (NA)' };

/** The cells of a sheet (a list of rows) as lines of text, " | " between the cells; empty cells and rows are left out. */
export function sheetText(rows) {
  return (rows || [])
    .map((row) => (row || []).map((cell) => String(cell ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '))
    .filter(Boolean)
    .join('\n');
}

/** "6480003-2900009" or "AD Code 6680002 (JP Morgan)": the seven digits ICEGATE takes. */
export const adCodeOf = (value) => (/\d{7}/.exec(String(value ?? '').replace(/\s/g, '')) || [''])[0];

// Papers that claim RoDTEP / RoSCTL but give no wording for Marks & Numbers get the office's own line (the ready
// texts of the Marks box) - the checklists of such jobs carry it
const claimedMarks = (shipment) => MARKS_TEXTS.filter((entry) => shipment?.claims?.[entry.key] === true);
export const officeMarksFor = (shipment) => (plain(shipment?.marks) ? '' : claimedMarks(shipment).map((entry) => entry.text).join(', '));

/** One invoice of the answer in the shape invoiceFromExtract takes (the consignee is the buyer of the old shape). */
export function invoiceExtract(shipment, invoiceIndex = 0) {
  const invoice = (shipment?.invoices || [])[invoiceIndex] || {};
  return { ...invoice, buyerName: shipment?.consignee?.name || '' };
}

const moneyOf = (lines) => Math.round((Array.isArray(lines) ? lines : []).reduce((sum, line) => sum + Math.abs(numberOf(line?.amount)), 0) * 100) / 100;
const namedLines = (lines) => (Array.isArray(lines) ? lines : []).filter((line) => numberOf(line?.amount)).map((line) => `${plain(line.label) || 'no name'} ${Math.abs(numberOf(line.amount)).toFixed(2)}`).join(', ');

// AP / LC / DA / DP as the reading gives it; anything else is no nature
const PAYMENT_NATURES_READ = ['AP', 'LC', 'DA', 'DP'];
const paymentNatureOf = (invoice) => {
  const code = capitals(invoice?.paymentNature).slice(0, 2);
  return PAYMENT_NATURES_READ.includes(code) ? code : '';
};
// An invoice that does not say how it is paid: the office files it as DP (direct payment) - most invoices print only
// a credit period ("180 Days"). A job with NFEI = Yes brings no payment at all, so its invoices are NA.
const isNfei = (job) => /^y/i.test(plain(job?.nfeiFlag));
export const assumedPaymentNature = (job) => (isNfei(job) ? 'NA' : 'DP');

/**
 * What the invoice form gets on top of invoiceFromExtract: the commission asked for in the mail, the payment days and
 * the nature of payment. `job` is the job on the screen (its NFEI box decides the nature when the papers say none).
 */
export function invoiceExtras(shipment, invoiceIndex = 0, job = {}) {
  const invoice = (shipment?.invoices || [])[invoiceIndex] || {};
  const extras = {};
  const commission = numberOf(shipment?.commissionPercent);
  if (commission > 0 && commission < 100) {
    extras.commissionRate = String(commission);
    // of the invoice value on an invoice that carries freight (CIF / C&F), of the FOB on a FOB one - as iCAFFE does
    extras.commType = commissionBasisFor(contractFromTerms(invoice.incoterm, { insured: numberOf(invoice.insurance) > 0 }));
    extras.commissionCurr = capitals(invoice.currency).slice(0, 3);
  }
  // what the invoice adds to its goods (service charge, packing) is the Pack Charge of the job, what it takes off
  // ("Less imported frames") the Other Deduction - as on the office's own checklists of such invoices
  // a commission printed as an amount ("Commission USD 200") goes in as that amount; a percentage wins when both are read
  const commissionAmount = numberOf(invoice.commissionAmount) || numberOf(shipment?.commissionAmount);
  if (!extras.commissionRate && commissionAmount > 0) Object.assign(extras, { commissionAmount: String(commissionAmount), commissionCurr: capitals(invoice.currency).slice(0, 3) });
  if (plain(invoice.contractNo)) extras.contractNo = capitals(invoice.contractNo).slice(0, 30);
  const added = moneyOf(invoice.addedCharges);
  if (added > 0) Object.assign(extras, { packingAmount: String(added), packingCurr: capitals(invoice.currency).slice(0, 3) });
  const takenOff = moneyOf(invoice.deductions);
  if (takenOff > 0) Object.assign(extras, { otherAmount: String(takenOff), otherCurr: capitals(invoice.currency).slice(0, 3) });
  // The Invoice Value box is then the value of the goods themselves: the FOB is worked out from it as
  // value + packing - deductions, which must come back to the total printed. Checked on three approved checklists
  // (jobs 32962, 33298, 33300): EUR 974.52 of goods + 82 - 205 = FOB 851.52, and the PMV is 110% of (974.52 - 205).
  const total = numberOf(invoice.totalValue);
  if ((added > 0 || takenOff > 0) && total > 0) extras.value = (total - added + takenOff).toFixed(2);
  // the taxable value and the IGST of the client's own tax invoice are typed figures, not worked out from the FOB
  if (hasPaperTax(shipment, invoice)) extras.igstBasedOn = 'MANUAL';
  const days = Math.round(numberOf(invoice.paymentDays));
  if (days > 0) extras.pymtPeriod = String(days);
  // the nature of payment the papers state (or the exporter's Export AI Rules give); when they say none, the
  // office's own choice for such an invoice - the Read window says so, for the operator to check
  // goods of no commercial value bring no payment: NA, as on an NFEI job
  extras.pymtNature = paymentNatureOf(invoice) || assumedPaymentNature(shipment?.isNfei === true ? { nfeiFlag: 'Yes' } : job);
  return extras;
}

const GSTIN = /^\d{2}[A-Z0-9]{13}$/;
const exporterGstin = (shipment, job) => [job?.shipperGstin, shipment?.exporter?.gstin].map((value) => capitals(value).replace(/[^A-Z0-9]/g, '')).find((value) => GSTIN.test(value)) || '';

// the IGST status the papers settle: P or LUT in words, or P because the invoice charges IGST; '' when they say nothing
const igstCodeByPapers = (shipment, invoice) => {
  const said = capitals(shipment?.igstStatus);
  if (said === 'P' || said === 'LUT') return said;
  // an invoice that charges IGST is a supply with payment of tax even when nobody wrote the words
  return numberOf(invoice?.igstAmountInr) > 0 || numberOf(invoice?.gstAmount) > 0 ? 'P' : '';
};

/**
 * The IGST status of an invoice that neither charges IGST nor says how it is supplied: a registered exporter who
 * charges no tax exports under bond / LUT, and one with no GSTIN has no IGST to speak of. It is the office's rule,
 * not the papers' word, so the Read window says it was put.
 */
export const assumedIgstCode = (shipment, job) => (exporterGstin(shipment, job) ? 'LUT' : 'NA');

/** What every item of the invoice gets: the IGST status and the end use the papers print. */
export function itemExtras(shipment, invoiceIndex = 0, job = {}) {
  const extras = {};
  const invoice = (shipment?.invoices || [])[invoiceIndex] || {};
  extras.igstPayStatus = IGST_STATUS_OF_CODE[igstCodeByPapers(shipment, invoice) || assumedIgstCode(shipment, job)];
  const endUse = capitals(shipment?.endUse).replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z]{3}\d{3}$/.test(endUse)) extras.endUse = endUse;
  return extras;
}

const NAME_LINE = 35;

/**
 * A name on the one line of 35 characters the Shipping Bill gives it: first the spaces around "/" and "&" go
 * ("ADAM FLETCHER / AVERY STEPHEN C/O UPS" fits as "ADAM FLETCHER/AVERY STEPHEN C/O UPS", the way the office types
 * it); a name still too long ends on a whole word, never in the middle of one.
 */
export function nameInOneLine(name) {
  const whole = capitals(name).replace(/\s+/g, ' ');
  if (whole.length <= NAME_LINE) return whole;
  const tight = whole.replace(/\s*([/&])\s*/g, '$1');
  if (tight.length <= NAME_LINE) return tight;
  const cut = tight.slice(0, NAME_LINE + 1);
  return (cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : tight.slice(0, NAME_LINE)).trim();
}

// the kind of package as invoices write it -> the package code of the Shipping Bill; a kind not listed is PKG
const PACKAGE_KINDS = [[/PALLET|SKID/, 'PLT'], [/CRATE/, 'CRT'], [/CARTON|CTN/, 'CTN'], [/BOX/, 'BOX'], [/CASE/, 'CAS'], [/DRUM/, 'DRM'], [/BAG/, 'BAG'], [/ROLL/, 'RLS'], [/BUNDLE/, 'BDL']];
export function packageCodeOf(kind) {
  const written = capitals(kind);
  if (!written) return '';
  return (PACKAGE_KINDS.find(([pattern]) => pattern.test(written)) || [null, 'PKG'])[1];
}

// countries as invoices write them -> as the Country master names them
const COUNTRY_NAMES = { UK: 'UNITED KINGDOM', 'U.K.': 'UNITED KINGDOM', 'GREAT BRITAIN': 'UNITED KINGDOM', ENGLAND: 'UNITED KINGDOM', USA: 'UNITED STATES', 'U.S.A.': 'UNITED STATES', US: 'UNITED STATES', 'UNITED STATES OF AMERICA': 'UNITED STATES', UAE: 'UNITED ARAB EMIRATES', 'U.A.E.': 'UNITED ARAB EMIRATES', HOLLAND: 'NETHERLANDS', 'THE NETHERLANDS': 'NETHERLANDS' };

/** The row of the Country master ({ code, name }) for a country as the papers write it; null when it is not one. */
export function countryOf(countries, written) {
  const list = Array.isArray(countries) ? countries : [];
  const typed = capitals(written).replace(/\s+/g, ' ');
  if (!typed || !list.length) return null;
  const name = COUNTRY_NAMES[typed] || typed;
  const exact = list.find((country) => capitals(country.name) === name);
  if (exact) return exact;
  if (/^[A-Z]{2}$/.test(typed)) return list.find((country) => capitals(country.code) === typed) || null;
  // "UNITED STATES" for a master that says "UNITED STATES OF AMERICA": the only country that begins with it
  const starting = list.filter((country) => capitals(country.name).startsWith(name) || name.startsWith(capitals(country.name)));
  return starting.length === 1 ? starting[0] : null;
}

// the address without the country at its end ("..., NN3 6XF, United Kingdom" -> "..., NN3 6XF")
function withoutCountry(address, names) {
  let text = plain(address);
  names.map(capitals).filter(Boolean).forEach((name) => {
    while (capitals(text).replace(/[\s,.-]+$/, '').endsWith(name)) text = text.slice(0, capitals(text).lastIndexOf(name)).replace(/[\s,.-]+$/, '');
  });
  return text;
}

const DELHI_AIRPORT = /\b(IGI|I\.G\.I|INDIRA GANDHI|DELHI|DEL|INDEL4)\b/;
const DELHI_AIR_CARGO = 'INDEL4';

/**
 * The customs location for the job, as a row of the ports master: INDEL4 when the papers name Delhi's airport, or
 * name no Indian port at all and the shipment is by air (the job's mode when the papers do not say). null when the
 * job has a location already, the master has no INDEL4, or the papers name another port.
 */
export function customsLocationOf(shipment, job, customsPorts) {
  if (!isBlank(job?.customsPortCode)) return null;
  const printed = capitals(shipment?.portOfLoading);
  const mode = capitals(shipment?.shipmentMode) || capitals(job?.shipmentMode) || 'AIR';
  const isDelhiAir = mode === 'AIR' && (!printed || DELHI_AIRPORT.test(printed));
  if (!isDelhiAir) return null;
  return (Array.isArray(customsPorts) ? customsPorts : []).find((port) => capitals(port.portCode) === DELHI_AIR_CARGO) || null;
}

const CITY_CODE = /ALL AIRPORTS|CITY CODE/;
const IS_AIRPORT = /\b(APT|AIRPORT)\b/;

/**
 * The foreign port the papers name, out of the foreign ports the SB Header offers ({ portCode, portName, countryCode,
 * category }), in the country of destination. By air: the airports of that city - the row that stands for all of
 * them when the list has one (London: LON, as the office files it), else the airport when the city has only one.
 * By sea: the one port whose name is exactly the name read. null when none or several fit (Lyon has two airports in
 * the lists): the operator then chooses, nothing is guessed.
 */
export function foreignPortOf(foreignPorts, written, countryCode, mode = 'AIR') {
  const name = capitals(written).replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const country = capitals(countryCode);
  const list = (Array.isArray(foreignPorts) ? foreignPorts : []).filter((port) => !country || capitals(port.countryCode) === country || (!port.countryCode && capitals(port.portCode).startsWith(country)));
  if (!name || !list.length) return null;
  const onlyOne = (ports) => ([...new Set(ports.map((port) => capitals(port.portCode)))].length === 1 ? ports[0] : null);
  if (capitals(mode) !== 'AIR') return onlyOne(list.filter((port) => capitals(port.category) !== 'AIR' && capitals(port.portName) === name));
  const ofCity = list.filter((port) => {
    const portName = capitals(port.portName);
    const startsWithCity = portName === name || portName.startsWith(`${name} `) || portName.startsWith(`${name}-`);
    return startsWithCity && (capitals(port.category) === 'AIR' || IS_AIRPORT.test(portName));
  });
  return onlyOne(ofCity.filter((port) => CITY_CODE.test(capitals(port.portName)))) || onlyOne(ofCity);
}

const joined = (...parts) => parts.map(plain).filter(Boolean).join(', ');

/**
 * The header values read, as rows for the window: { label, value, key, state } where state is
 *   'put'  - goes into the empty box `key` of the job
 *   'kept' - the box already holds something, which stays (shown as `now`)
 *   'show' - a party, port or country: the operator picks it from the master
 * and `patch`, the boxes to fill.
 */
/** The containers the papers list, each as "ABCD1234567 (seal 998877)". */
export const containersOfPapers = (shipment) => (Array.isArray(shipment?.containers) ? shipment.containers : [])
  .filter((one) => plain(one?.containerNo))
  .map((one) => `${capitals(one.containerNo)}${plain(one.sealNo) ? ` (seal ${plain(one.sealNo)})` : ''}`);

export function headerFromShipment(shipment, job = {}, masters = {}) {
  const exporter = shipment?.exporter || {};
  const consignee = shipment?.consignee || {};
  const buyer = shipment?.buyer || {};
  const rows = [];
  const patch = {};
  const show = (label, value) => { if (plain(value)) rows.push({ label, value: plain(value), state: 'show' }); };
  const put = (label, key, value) => {
    if (!plain(value)) return;
    if (isBlank(job[key])) {
      patch[key] = value;
      rows.push({ label, value: plain(value), key, state: 'put' });
    } else rows.push({ label, value: plain(value), key, state: 'kept', now: plain(job[key]) });
  };

  show('Exporter', exporter.name);
  show('IEC', capitals(exporter.iec));
  show('GSTIN', capitals(exporter.gstin));
  show('Branch Code', exporter.branchCode);
  show('State / District of origin', joined(exporter.state, exporter.district));
  put('AD Code', 'adCode', adCodeOf(exporter.adCode || shipment?.adCode));
  // the location of the job: the Delhi air cargo complex when the papers name Delhi's airport, or name no port at
  // all on an air shipment - the office files there. Another port is shown and left for the operator
  const location = customsLocationOf(shipment, job, masters.customsPorts);
  if (location) {
    put('Location (Port)', 'customsPortCode', location.portCode);
    if (patch.customsPortCode) Object.assign(patch, { customsPortName: location.portName, shipmentMode: 'AIR', ...(isBlank(job.natureOfCargo) ? { natureOfCargo: 'P' } : {}) });
  }
  if (job.consigneeId) show('Consignee', consignee.name);
  else put('Consignee', 'consigneeName', nameInOneLine(consignee.name));
  // the consignee's address over the four lines of the job, and its country from the Country master
  const country = countryOf(masters.countries, consignee.country) || countryOf(masters.countries, shipment?.destinationCountry);
  // words the client wants after the consignee's name ("Subsidiary of Holding Company's Holding Company") open the
  // address, as the office types them: the name box itself has no room for them
  const street = [plain(consignee.afterName), withoutCountry(consignee.address, [consignee.country, country?.name])].filter(Boolean).join(', ');
  const hasAddress = ['consigneeAddress1', 'consigneeAddress2', 'consigneeAddress3', 'consigneeAddress4'].some((key) => !isBlank(job[key]));
  if (job.consigneeId || hasAddress) show('Consignee address', joined(street, consignee.country));
  else if (plain(street)) {
    const [line1 = '', line2 = '', line3 = '', line4 = ''] = inLines(street, 4);
    Object.assign(patch, { consigneeAddress1: line1, consigneeAddress2: line2, consigneeAddress3: line3, consigneeAddress4: line4 });
    rows.push({ label: 'Consignee address', value: [line1, line2, line3, line4].filter(Boolean).join(' | '), key: 'consigneeAddress1', state: 'put' });
  }
  if (country && !job.consigneeId) {
    put('Consignee country', 'consigneeCountryCode', country.code);
    if (patch.consigneeCountryCode) patch.consigneeCountry = country.name;
  } else if (!country) show('Consignee country', consignee.country);
  show('Buyer (other than consignee)', joined(buyer.name, buyer.address));
  if (!location) show('Port of loading', shipment?.portOfLoading);
  // where the goods go: the country, and the port of discharge as the destination port too (as the office files it)
  const destination = countryOf(masters.countries, shipment?.destinationCountry) || country;
  if (destination) {
    put('Country of destination', 'destCountryCode', destination.code);
    if (patch.destCountryCode) patch.destCountryName = destination.name;
  } else show('Country of destination', shipment?.destinationCountry);
  const portName = plain(shipment?.portOfDischarge) || plain(shipment?.finalDestination);
  const mode = capitals(shipment?.shipmentMode) || capitals(job.shipmentMode) || 'AIR';
  const port = foreignPortOf(masters.foreignPorts, portName, destination?.code, mode);
  if (port && isBlank(job.destPortCode)) {
    Object.assign(patch, { destPortCode: port.portCode, destPortName: port.portName });
    rows.push({ label: 'Destination / discharge port', value: `${port.portCode} - ${port.portName} (for "${portName}")`, key: 'destPortCode', state: 'put' });
  } else if (port) rows.push({ label: 'Destination / discharge port', value: `${port.portCode} - ${port.portName}`, key: 'destPortCode', state: 'kept', now: plain(job.destPortCode) });
  else show('Port of discharge', portName ? `${portName} - choose it on the SB Header` : '');
  if (plain(shipment?.finalDestination) && plain(shipment?.finalDestination) !== portName) show('Final destination', joined(shipment?.finalDestination, shipment?.destinationCountry));
  put('Total Packages', 'autoField_14', figure(shipment?.packages, 0));
  put('Kind of packages', 'pkgsUnit', packageCodeOf(shipment?.packageKind));
  put('Gross Wt. (KGS)', 'autoField_18', figure(shipment?.grossWeightKg, 3));
  put('Net Wt. (KGS)', 'autoField_19', figure(shipment?.netWeightKg, 3));
  put('Marks No', 'autoField_16', capitals(shipment?.marks) || officeMarksFor(shipment));
  if ((patch.autoField_18 || patch.autoField_19) && isBlank(job.grWtUnit)) patch.grWtUnit = 'KGS';

  // the exporter's PAN when the job has none: the one printed, else the one inside the GSTIN (its 3rd to 12th character)
  const pan = [capitals(exporter.pan).replace(/[^A-Z0-9]/g, ''), capitals(exporter.gstin).replace(/[^A-Z0-9]/g, '').slice(2, 12)]
    .find((value) => /^[A-Z]{5}\d{4}[A-Z]$/.test(value));
  put('PAN No', 'autoField_12', pan);
  // goods of no commercial value: the job is NFEI (the category is the operator's to choose)
  if (shipment?.isNfei === true) {
    const already = isNfei(job);
    if (!already) patch.nfeiFlag = 'Yes';
    rows.push({ label: 'NFEI', value: `Yes - ${plain(shipment.nfeiReason) || 'no commercial value'}`, key: 'nfeiFlag', state: already ? 'kept' : 'put', now: plain(job.nfeiFlag) });
  }
  show('Trade benefit printed', capitals(shipment?.tradeBenefit));
  show('Origin declaration printed', plain(shipment?.originDeclaration));
  show('Manufacturer (other than exporter)', joined(shipment?.manufacturer?.name, shipment?.manufacturer?.address));
  show('Containers', containersOfPapers(shipment).join(', '));

  const claims = shipment?.claims || {};
  const claimed = [['rodtep', 'RoDTEP'], ['drawback', 'Drawback'], ['rosctl', 'RoSCTL']].filter(([key]) => claims[key] === true).map(([, name]) => name);
  if (claimed.length) rows.push({ label: 'Claims', value: `${claimed.join(', ')} - set the scheme on the items`, state: 'show' });
  return { rows, patch };
}

const letters = (value) => capitals(value).replace(/[^A-Z0-9]/g, '');
// a place under its present name, so that Gurgaon on an old address meets Gurugram on a new invoice
const PLACE_NOW = { GURGAON: 'GURUGRAM', BANGALORE: 'BENGALURU', BOMBAY: 'MUMBAI', MADRAS: 'CHENNAI', CALCUTTA: 'KOLKATA', ALLAHABAD: 'PRAYAGRAJ' };
const wordsOf = (value) => capitals(value).split(/[^A-Z0-9]+/).filter((word) => word.length > 2 && !ADDRESS_FILLERS.has(word)).map((word) => PLACE_NOW[word] || word);
const ADDRESS_FILLERS = new Set(['PLOT', 'ROAD', 'SECTOR', 'INDIA', 'THE', 'AND', 'NEAR', 'OPP', 'DISTT', 'DIST', 'PVT', 'LTD', 'LIMITED', 'PRIVATE']);
const digitsOf = (value) => String(value ?? '').replace(/\D/g, '');
const WEAK_FIT = 20;
const ONLY_ADDRESS = 'the only address of this exporter in the Party Master';

// how well one saved address of the exporter fits the address printed on the invoice
function addressFit(option, exporter, isOnlyBranchOfGstin = false) {
  const reasons = [];
  let score = 0;
  const printedBranch = digitsOf(exporter.branchCode);
  if (printedBranch && printedBranch === digitsOf(option.branchSrNo)) { score += 100; reasons.push(`same branch code ${printedBranch}`); }
  const printedGstin = letters(exporter.gstin);
  // a GSTIN is one registered place: when only one address of the exporter carries it, that is the address
  if (printedGstin && printedGstin === letters(option.gstin)) {
    score += isOnlyBranchOfGstin ? 45 : 15;
    reasons.push(isOnlyBranchOfGstin ? 'the only address with this GSTIN' : 'same GSTIN');
  }
  const printedAddress = capitals(`${exporter.address || ''} ${exporter.pinCode || ''}`);
  const pin = digitsOf(option.pinCode);
  if (pin.length === 6 && printedAddress.includes(pin)) { score += 40; reasons.push(`PIN ${pin}`); }
  const savedWords = wordsOf(`${option.address1 || ''} ${option.address2 || ''} ${option.city || ''}`);
  const printedWords = new Set(wordsOf(printedAddress));
  const shared = savedWords.filter((word) => printedWords.has(word)).length;
  if (savedWords.length && shared) {
    score += Math.round((30 * shared) / savedWords.length);
    if (shared / savedWords.length >= 0.5) reasons.push('the address lines match');
  }
  return { score, reasons };
}

/**
 * The exporter of the papers among the saved exporters (`options`: one entry per address / branch of a party, as the
 * Exporter box lists them). Found by IEC; without one by the PAN inside the GSTIN; never by name alone, because two
 * companies can carry almost the same name. Among the addresses of that exporter the one printed on the invoice is
 * chosen: by the branch code when the invoice prints it, else by PIN code and address words.
 * Answers { option, sure, why, addresses } - sure is false when no address stands out (the operator picks the
 * branch) - or null when the exporter is not in the Party Master.
 */
export function matchExporter(options, exporter = {}) {
  const iec = letters(exporter.iec);
  const pan = letters(exporter.gstin).slice(2, 12);
  let found = iec.length === 10 ? (options || []).filter((option) => letters(option.taxId) === iec) : [];
  if (!found.length && pan.length === 10) found = (options || []).filter((option) => letters(option.panNumber) === pan || letters(option.gstin).slice(2, 12) === pan);
  if (!found.length) return null;
  const printedGstin = letters(exporter.gstin);
  const isOnlyOne = Boolean(printedGstin) && found.filter((option) => letters(option.gstin) === printedGstin).length === 1;
  const ranked = found.map((option) => ({ option, ...addressFit(option, exporter, isOnlyOne) })).sort((a, b) => b.score - a.score);
  const [best, next] = ranked;
  if (ranked.length === 1) return { option: best.option, sure: true, why: best.reasons.join(', ') || ONLY_ADDRESS, addresses: 1 };
  const standsOut = best.score >= 40 && best.score - next.score >= 15;
  return { option: best.option, sure: standsOut, why: best.reasons.join(', '), addresses: ranked.length };
}

/**
 * Among the branches DGFT lists for an IEC (branchCode, address1, address2, city, pinCode, gstin), the one the
 * printed address points at: { index, sure, why }. index is -1 when nothing fits at all.
 */
export function bestDgftBranch(branches, printed = {}) {
  const ranked = (branches || [])
    .map((branch, index) => ({ index, ...addressFit({ ...branch, branchSrNo: branch.branchCode }, printed) }))
    .sort((a, b) => b.score - a.score);
  const [best, next] = ranked;
  // one shared word (a city in a road name) is not a fit: nothing is offered rather than a guess
  if (!best || best.score < WEAK_FIT) return { index: -1, sure: false, why: '' };
  const sure = best.score >= 40 && (!next || best.score - next.score >= 15);
  return { index: best.index, sure, why: best.reasons.join(', ') };
}

// a name for a party, any text for a box, any figure but 0 for a number
const hasValue = (value) => (value && typeof value === 'object' ? Boolean(plain(value.name)) : Boolean(plain(value)) && plain(value) !== '0');
const OF_ONE_INVOICE = ['consignee', 'buyer', 'portOfLoading', 'portOfDischarge', 'finalDestination', 'destinationCountry', 'shipmentMode', 'packages', 'packageKind', 'grossWeightKg', 'netWeightKg', 'commissionPercent', 'marks', 'igstStatus', 'endUse', 'endUseReason'];

// the numbers an invoice is called by in a note: the whole number and, for a long one, its last four digits ("9580")
const namesOf = (invoiceNo) => {
  const whole = capitals(invoiceNo);
  const digits = whole.replace(/\D/g, '');
  return [whole, ...(digits.length >= 6 ? [digits.slice(-4)] : [])].filter(Boolean);
};
const speaksOf = (line, names) => names.some((name) => new RegExp(`(^|[^A-Z0-9])${name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}($|[^A-Z0-9])`).test(capitals(line)));

/**
 * The shipment as the chosen invoice sees it. Papers with several invoices are several shipping bills: what an invoice
 * says about itself (consignee, buyer, port, weights, commission) wins over the shipment's, its own notes are added,
 * and a general note that only speaks of other invoices is left out (`hiddenNotes` counts those).
 */
export function shipmentOfInvoice(shipment, invoiceIndex = 0) {
  const invoices = shipment?.invoices || [];
  const invoice = invoices[invoiceIndex] || {};
  const own = Object.fromEntries(OF_ONE_INVOICE.filter((key) => hasValue(invoice[key])).map((key) => [key, invoice[key]]));
  const mine = namesOf(invoice.invoiceNo);
  const others = invoices.filter((_, index) => index !== invoiceIndex).flatMap((other) => namesOf(other.invoiceNo)).filter((name) => !mine.includes(name));
  const general = shipment?.notes || [];
  const kept = invoices.length > 1 ? general.filter((note) => speaksOf(note, mine) || !speaksOf(note, others)) : general;
  // words to follow the consignee's name are usually said once, in the mail: they stay with an invoice that names
  // the same consignee without them
  const afterName = plain(shipment?.consignee?.afterName);
  if (afterName && own.consignee && !plain(own.consignee.afterName) && sameParty(own.consignee.name, shipment.consignee.name)) own.consignee = { ...own.consignee, afterName };
  return { ...shipment, ...own, notes: [...kept, ...(invoice.notes || [])], hiddenNotes: general.length - kept.length };
}

const paysIgstByPapers = (shipment, invoice) => capitals(shipment?.igstStatus) === 'P' || (!plain(shipment?.igstStatus) && (numberOf(invoice?.igstAmountInr) > 0 || numberOf(invoice?.gstAmount) > 0));
const hasPaperTax = (shipment, invoice) => paysIgstByPapers(shipment, invoice) && numberOf(invoice?.taxableValueInr) > 0 && numberOf(invoice?.igstAmountInr) > 0;
const GST_RATES = [0.1, 0.25, 1.5, 3, 5, 12, 18, 28];
const cents = (value) => Math.round(value * 100) / 100;
// a half paisa goes up, also when the sum falls a hair under it (57109.725 is kept as 57109.72499...)
const paise = (value) => Math.round(value * 100 + 1e-6) / 100;

/** "Pcs", "Pieces", "Nos", "Each" are one unit to Customs: NOS (as on the office's checklists); KG / Kilos are KGS. */
export function sbUnitOf(unit) {
  const typed = capitals(unit).replace(/[^A-Z]/g, '');
  if (/^(PCS?|PIECES?|NOS?|NUMBERS?|EA|EACH|UNITS?|U)$/.test(typed)) return 'NOS';
  if (/^(KGS?|KILOGRAMS?|KILOS?)$/.test(typed)) return 'KGS';
  return typed.slice(0, 3);
}

/**
 * The taxable value and IGST of the tax invoice shared over the items by their value (one item gets all of it; the
 * last item takes what is left, so the items add up to the paper to the paisa). Items come back untouched when the
 * papers print no tax or the supply is under LUT.
 */
export function itemsWithPaperTax(shipment, invoiceIndex, items) {
  const invoice = (shipment?.invoices || [])[invoiceIndex] || {};
  const list = items || [];
  const worth = list.reduce((sum, item) => sum + numberOf(item.totalFc), 0);
  if (!hasPaperTax(shipment, invoice) || !(worth > 0)) return list;
  const taxable = numberOf(invoice.taxableValueInr);
  const igst = numberOf(invoice.igstAmountInr);
  const exact = (igst / taxable) * 100;
  const rate = GST_RATES.find((percent) => Math.abs(percent - exact) <= 0.05) ?? cents(exact);
  // an invoice whose items are taxed at different rates (5% and 18%): each item keeps the rate printed for it and
  // pays it on its own share of the taxable value; the last item still takes what is left of the paper's IGST
  const ownRates = list.map((item) => numberOf(item.igstRate));
  const isMixed = ownRates.every((percent) => percent > 0) && new Set(ownRates).size > 1;
  // Each item pays the rate on its own taxable value and the last one takes what is left of the paper's IGST, so
  // the total stays the paper's - the way the office's checklists do it (iCAFFE job 33401, 18% of 15,673.95 /
  // 155,936.13 / 197,640.00: 2,821.31, 28,068.50 and the rest, 35,574.88). A paper whose IGST is not one of the
  // GST rates is shared by the value of the items instead.
  const byRate = isMixed || GST_RATES.includes(rate);
  let taxableLeft = taxable;
  let igstLeft = igst;
  return list.map((item, index) => {
    const isLast = index === list.length - 1;
    const share = numberOf(item.totalFc) / worth;
    const itemRate = isMixed ? ownRates[index] : rate;
    const itemTaxable = isLast ? cents(taxableLeft) : cents(taxable * share);
    const itemIgst = isLast ? cents(igstLeft) : byRate ? paise((itemTaxable * itemRate) / 100) : cents(igst * share);
    taxableLeft -= itemTaxable;
    igstLeft -= itemIgst;
    return { ...item, taxableValue: itemTaxable.toFixed(2), igstRate: String(itemRate), igstAmt: itemIgst.toFixed(2) };
  });
}

/**
 * The one scheme code the papers settle for every item of the invoice ('' when they settle none, or not the same for
 * all): what the "Scheme for all items" box of the Read window starts from.
 */
export function settledSchemeCode(shipment, invoiceIndex = 0) {
  const items = ((shipment?.invoices || [])[invoiceIndex] || {}).items || [];
  const codes = [...new Set(items.map((item) => schemeCodeFromPapers(shipment, item)))];
  return codes.length === 1 ? codes[0] : '';
}

/**
 * The scheme code the papers themselves settle: 99 for goods of no commercial value, 60 for a RoSCTL claim, 19 for an
 * item with a drawback serial, 21 for a 100% EOU; else ''.
 */
export function schemeCodeFromPapers(shipment, readItem) {
  // no commercial value: 99 (NFEI), whatever else the papers print; a RoSCTL claim goes with drawback as 60
  if (shipment?.isNfei === true) return '99';
  if (shipment?.claims?.rosctl === true) return '60';
  if (plain(readItem?.drawbackSerial)) return '19';
  return shipment?.isEou === true ? '21' : '';
}

/**
 * The items of the chosen invoice as they go on the job: the unit Customs takes, the IGST status and end use of the
 * papers, the scheme the papers settle, RoDTEP by the same rule the Items tab uses (the RoDTEP schedule), and the tax
 * of the client's tax invoice. `items` are the rows of invoiceFromExtract, `schemes` / `rodteps` the two masters.
 */
const sameName = (one, other) => capitals(one).replace(/[^A-Z0-9]/g, '') === capitals(other).replace(/[^A-Z0-9]/g, '');

/**
 * The Manf. Details of an item when the papers name a manufacturer that is not the exporter (a merchant exporter):
 * the name, the address and the GSTIN as the code. The operator checks the window - the state and the PIN are his.
 */
export function manufacturerOfPapers(shipment, job = {}) {
  const maker = shipment?.manufacturer || {};
  const name = capitals(maker.name);
  if (!name || sameName(name, shipment?.exporter?.name) || sameName(name, job?.shipperName)) return {};
  const gstin = capitals(maker.gstin).replace(/[^A-Z0-9]/g, '');
  return {
    manfDetails: 'Y', manfProdName: name.slice(0, 50), manfProdAddress1: capitals(maker.address).slice(0, 70),
    ...(gstin.length === 15 ? { manfProdCdType: 'G', manfProdCode: gstin } : {}),
  };
}

// rodtepEnded: the last day of RoDTEP is over for this job's Shipping Bill (utils/rodtepDue.js) - no item claims it
export function itemsForJob({ shipment, invoiceIndex = 0, items, schemes, rodteps, job, schemeForAll = '', rodtepEnded = false }) {
  const invoice = (shipment?.invoices || [])[invoiceIndex] || {};
  const perItem = itemExtras(shipment, invoiceIndex, job);
  const dressed = (items || []).map((item, index) => {
    const unit = sbUnitOf(item.unit);
    // the scheme the operator chose for the whole invoice wins over what the papers settle for one item
    const code = plain(schemeForAll) || schemeCodeFromPapers(shipment, (invoice.items || [])[index]);
    const master = (schemes || []).find((scheme) => plain(scheme.code) === code);
    const scheme = code ? (master ? `${master.code} - ${master.desc}` : code) : item.scheme;
    const flag = rodtepFlagFor({ scheme, ritc: item.ritc }, job, rodteps, { ended: rodtepEnded });
    // what the papers print for this item only: the drawback serial (the Drawback row is opened with it and takes its
    // rates from the schedule) and the net weight (the quantity in KGS of the SQC / RoDTEP rows of an item sold in NOS)
    const readItem = (invoice.items || [])[index] || {};
    const dbkNo = capitals(readItem.drawbackSerial).replace(/[^A-Z0-9]/g, '');
    const netWeightKg = numberOf(readItem.netWeightKg);
    // the GST rate printed for this item: an invoice can carry items at 5% and at 18%
    const igstRate = numberOf(readItem.igstRate);
    return {
      ...item, ...perItem, unit, rateUnit: unit, scheme,
      ...(dbkNo ? { dbkNo } : {}),
      ...(netWeightKg > 0 ? { netWeightKg: String(netWeightKg) } : {}),
      ...(igstRate > 0 && igstRate <= 100 ? { igstRate: String(igstRate) } : {}),
      ...manufacturerOfPapers(shipment, job),
      ...(flag ? { rodtep: flag, reward: flag, rewardItem: flag } : {}),
    };
  });
  return itemsWithPaperTax(shipment, invoiceIndex, dressed);
}

const sameParty = (one, other) => capitals(one).replace(/[^A-Z0-9]/g, '') === capitals(other).replace(/[^A-Z0-9]/g, '');
const SB_LINE = 35; // a name or an address line of the Shipping Bill

// An address over lines of 35 characters. The parts between commas stay whole where they can (a post code is not
// left alone on the next line); a part longer than a line is broken between words. What has no room on the last
// line is cut there.
function inLines(value, count) {
  const lines = [];
  const add = (text, glue) => {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last}${glue}${text}`.length <= SB_LINE) lines[lines.length - 1] = `${last}${glue}${text}`;
    else lines.push(text.slice(0, SB_LINE));
  };
  capitals(value).replace(/\s+/g, ' ').split(',').map((part) => part.trim()).filter(Boolean).forEach((part) => {
    if (part.length <= SB_LINE) add(part, ', ');
    else part.split(' ').forEach((word, index) => add(word, index === 0 ? ', ' : ' '));
  });
  return [...lines.slice(0, count - 1), lines.slice(count - 1).join(', ').slice(0, SB_LINE)].filter(Boolean);
}

/**
 * The buyer boxes of the invoice when the papers name a buyer that is not the consignee (goods delivered to a
 * warehouse or a courier, billed to the buyer): Consignee Same = N, the name and the address over four lines.
 * {} when the buyer is the consignee or no buyer is named - the invoice then follows the SB Header, as always.
 */
export function buyerOfInvoice(shipment) {
  const buyer = shipment?.buyer || {};
  if (!plain(buyer.name) || sameParty(buyer.name, shipment?.consignee?.name)) return {};
  const name = capitals(buyer.name).slice(0, SB_LINE);
  const [line1 = '', line2 = '', line3 = '', line4 = ''] = inLines(buyer.address, 4);
  return { consigneeSame: 'N', buyer: name, buyerName: name, buyerAddress1: line1, buyerAddress2: line2, buyerAddress3: line3, buyerAddress4: line4 };
}

/**
 * The charges of the chosen invoice as rows of the Read window: the contract, freight, insurance, commission, packing
 * and other deductions, as "Put in the job" puts them on the Invoices tab. The window used to list none of them, so
 * a reading that had missed the freight looked just like one that had it. `read` is the invoice as the AI gave it,
 * `onJob` the same invoice in the boxes of the Invoices tab. Freight or insurance that the contract carries but the
 * papers do not print is said out loud, and so is one that is printed on an invoice that takes none.
 */
export function invoiceChargeRows(read, onJob) {
  const rows = [];
  const contract = capitals(onJob?.contractType || onJob?.natureOfContract);
  const terms = capitals(read?.incoterm || read?.incoterms);
  const money = (amount, currency) => `${capitals(currency).slice(0, 3) || capitals(onJob?.currency).slice(0, 3)} ${numberOf(amount)}`.trim();
  if (contract) rows.push({ label: 'Nature of contract', value: terms && terms !== contract ? `${contract} (the papers say ${terms})` : contract, state: 'put' });
  [['Freight', 'freight', ['CIF', 'CF']], ['Insurance', 'insurance', ['CIF', 'CI']]].forEach(([label, name, carriedBy]) => {
    const put = numberOf(onJob?.[`${name}Amount`]);
    const printed = numberOf(read?.[name]);
    if (put > 0) rows.push({ label, value: money(put, onJob[`${name}Curr`]), state: 'put' });
    else if (printed > 0) rows.push({ label, value: `${money(printed, read[`${name}Currency`])} is printed, but a ${contract || 'FOB'} invoice takes no ${name} - not put`, state: 'show' });
    else if (carriedBy.includes(contract)) rows.push({ label, value: 'Not printed on the papers - type it on the Invoices tab', state: 'show' });
  });
  const rate = numberOf(onJob?.commissionRate);
  if (rate > 0) rows.push({ label: 'Commission', value: `${rate} % of the ${capitals(onJob.commType) === 'CIF' ? 'invoice value' : 'FOB'}`, state: 'put' });
  else if (numberOf(onJob?.commissionAmount) > 0) rows.push({ label: 'Commission', value: money(onJob.commissionAmount, onJob.commissionCurr), state: 'put' });
  if (numberOf(onJob?.packingAmount) > 0) rows.push({ label: 'Packing & misc', value: money(onJob.packingAmount, onJob.packingCurr), state: 'put' });
  if (numberOf(onJob?.otherAmount) > 0) rows.push({ label: 'Other deductions', value: money(onJob.otherAmount, onJob.otherCurr), state: 'put' });
  return rows;
}

/** The lines the operator must read before the job is trusted: the model's own notes and what the figures show. */
/**
 * A note that only says "quantity x rate works out to 3,696.67, the invoice prints 3,696.66": the two amounts are a few
 * hundredths apart because the reader rounded the rate itself. It is no doubt about the invoice, so it is not shown.
 */
export function isRoundingNote(line) {
  const text = plain(line);
  if (!/\d\s*[x×*]\s*(?:[A-Z]{3}\s*)?\d/i.test(text)) return false;
  const amounts = (text.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((found) => Number(found.replace(/,/g, '')));
  if (amounts.length < 2) return false;
  const gap = Math.abs(amounts[amounts.length - 1] - amounts[amounts.length - 2]);
  return gap > 0 && gap <= 0.05;
}

export function shipmentWarnings(shipment, invoiceIndex = 0, job = {}, { schemeForAll = '' } = {}) {
  const invoice = (shipment?.invoices || [])[invoiceIndex] || {};
  // what the server set right comes first: it changed a figure, so it must be read
  const ofThisInvoice = (line) => !invoice.invoiceNo || !/^Invoice /.test(line) || line.startsWith(`Invoice ${invoice.invoiceNo}:`);
  const warnings = [...(shipment?.corrections || []).filter(ofThisInvoice), ...(shipment?.notes || []).filter((line) => !isRoundingNote(line))];
  const items = invoice.items || [];
  const itemsTotal = items.reduce((sum, item) => sum + (numberOf(item.amount) || numberOf(item.qty) * numberOf(item.unitPrice)), 0);
  const stated = numberOf(invoice.totalValue);
  const added = moneyOf(invoice.addedCharges);
  const takenOff = moneyOf(invoice.deductions);
  if (added) warnings.push(`The invoice adds ${namedLines(invoice.addedCharges)} - it goes into Pack Charge on the Invoices tab; the items keep their own values.`);
  if (takenOff) warnings.push(`The invoice takes off ${namedLines(invoice.deductions)} - it goes into Other Deduction on the Invoices tab; the items keep their own values.`);
  const due = itemsTotal + added - takenOff;
  if (stated && itemsTotal && Math.abs(stated - due) > 0.05) warnings.push(`The items${added || takenOff ? ' with these lines' : ''} add up to ${due.toFixed(2)} but the invoice total read is ${stated.toFixed(2)} - check the items.`);
  if (/^(INR|RS\.?|RUPEES?)$/.test(capitals(invoice.currency))) warnings.push('This invoice is in INR - if the export invoice of the shipment is in another currency, add that paper and read again.');
  const igst = numberOf(invoice.igstAmountInr);
  if (igst > 0) warnings.push(`The paper prints IGST ${igst.toFixed(2)}${numberOf(invoice.taxableValueInr) ? ` on a taxable value of ${numberOf(invoice.taxableValueInr).toFixed(2)}` : ''} - ${hasPaperTax(shipment, invoice) ? 'both go on the item(s) as typed figures (IGST Based On: MANUAL)' : 'the supply is not with payment of IGST, so they are not put on the items'}.`);
  if (/^[A-Z]{3}\d{3}$/.test(capitals(shipment?.endUse))) warnings.push(`End use ${capitals(shipment.endUse)}${plain(shipment.endUseReason) ? ` - ${plain(shipment.endUseReason)}` : ''}. Change it on the Items tab if the goods are used otherwise.`);
  else warnings.push('No end use was read - enter it on the Items tab.');
  const settled = [...new Set((invoice.items || []).map((item) => schemeCodeFromPapers(shipment, item)))];
  // a scheme chosen in the Read window for the whole invoice is what goes on the items, whatever the papers settle
  const chosenScheme = plain(schemeForAll);
  if (chosenScheme && !(settled.length === 1 && settled[0] === chosenScheme)) warnings.push(`Scheme ${chosenScheme} is put on every item of this invoice, as chosen here. Change single items on the Items tab (Change Scheme/RITC Code).`);
  else if (settled.length === 1 && settled[0] === '99') warnings.push('The papers say the goods have no commercial value - scheme 99 (NFEI) is put on the items.');
  else if (settled.length === 1 && settled[0] === '60') warnings.push('The papers claim RoSCTL - scheme 60 (Drawback and RoSCTL) is put on the items. Check the Drawback and RoSCTL rows on the Scheme tab.');
  else if (settled.length === 1 && settled[0] === '21') warnings.push('The papers say 100% EOU - scheme 21 is put on the items.');
  else if (settled.length === 1 && settled[0] === '19') warnings.push('The items have a drawback serial - scheme 19 is put on the items.');
  else if (settled.includes('')) warnings.push('The papers do not settle the scheme code - choose it above (Scheme for all items) or on the Items tab.');
  if (officeMarksFor(shipment)) warnings.push(`Marks & Numbers: the papers give no wording - the office's ${claimedMarks(shipment).map((entry) => entry.label).join(' and ')} line is put. Change it on the SB Header if the client wants other words.`);
  // the IGST status the papers do not settle: what is put, and why
  if (!igstCodeByPapers(shipment, invoice)) {
    warnings.push(assumedIgstCode(shipment, job) === 'LUT'
      ? 'IGST Status is not said on the papers and the invoice charges no IGST - Export Under Bond (LUT) is put on the items. Change it on the Items tab if the exporter has no LUT and pays IGST.'
      : 'IGST Status is not said on the papers and the exporter has no GSTIN - Not Applicable (NA) is put on the items. Change it on the Items tab if that is not so.');
  }
  // against payment of IGST, but no rate or amount of it on the papers: the items go in without one
  if (paysIgstByPapers(shipment, invoice) && !hasPaperTax(shipment, invoice) && items.length && !items.some((item) => numberOf(item.igstRate) > 0)) {
    warnings.push('IGST Status is Export Against Payment (P) but the papers print no IGST rate or amount - enter the IGST Rate % on every item (Items tab); the amount is worked out from it. To have it filled each time, write the rate in the Export AI Rules of the exporter.');
  }
  // the nature of payment: where it came from, or what is put when the papers say none
  const nature = paymentNatureOf(invoice);
  const printedTerms = plain(invoice.paymentTerms);
  const quotedTerms = printedTerms ? ` ("${printedTerms}")` : '';
  if (nature && invoice.paymentNatureFrom !== 'rules') warnings.push(`Nature of Payment ${nature} is taken from the papers${quotedTerms} - check it on the Invoices tab.`);
  if (!nature && items.length) {
    warnings.push(assumedPaymentNature(job) === 'NA'
      ? `Nature of Payment is not said on the papers${quotedTerms} - NA is put, as the job is NFEI (no payment comes). Change it on the Invoices tab if that is not so.`
      : `Nature of Payment is not said on the papers${quotedTerms} - DP (direct payment) is put, as for every invoice that does not say it. Change it on the Invoices tab if the payment comes another way (AP, LC, DA).`);
  }
  (shipment?.rulesApplied || []).forEach((line) => warnings.push(`Export AI Rules of the exporter: ${line}`));
  if (!items.length) warnings.push('No item was read for this invoice.');
  if (items.some((item) => String(item.ritc || '').replace(/\D/g, '').length !== 8)) warnings.push('An item has no 8 digit RITC - choose it on the Items tab.');
  // what the papers say and no box takes by itself, or takes in a way the operator has to finish
  if (shipment?.isNfei === true) warnings.push(`NFEI: the papers say the goods have no commercial value${plain(shipment.nfeiReason) ? ` ("${plain(shipment.nfeiReason)}")` : ''} - NFEI is set to Yes on the SB Header and the payment to NA. Choose the NFEI Category on the SB Header.`);
  if (shipment?.isReExport === true) warnings.push('RE-EXPORT: the papers say the goods were imported earlier - fill the Re-Export details (Bill of Entry no, date, item) on every item: Items tab > Re-Export [Y].');
  const benefit = capitals(shipment?.tradeBenefit).replace(/[^A-Z0-9]/g, '');
  if (benefit && benefit !== 'NCPTI') warnings.push(`The invoice prints the trade benefit ${benefit} - the SW Info row ORC / EPT of the items is NCPTI (no claim). Change its Info Code on the items if a trade agreement is claimed.`);
  const origin = plain(shipment?.originDeclaration);
  if (origin && (!benefit || benefit === 'NCPTI')) warnings.push(`The invoice carries a declaration of preferential origin (${origin}) - the SW Info row ORC / EPT of the items is NCPTI (no claim). Change its Info Code on the items if the preference is to be claimed on the shipping bill.`);
  if (manufacturerOfPapers(shipment, job).manfDetails) warnings.push(`The papers name the manufacturer ${capitals(shipment.manufacturer.name)} - it is put in Manf. Details of the items. Check the code, the state and the PIN there.`);
  const containers = containersOfPapers(shipment);
  if (containers.length) warnings.push(`The papers list ${containers.length} container(s): ${containers.join(', ')} - enter them in SB Header > Container Details.`);
  const invoiceCurrency = capitals(invoice.currency).slice(0, 3);
  [['Freight', invoice.freight, invoice.freightCurrency], ['Insurance', invoice.insurance, invoice.insuranceCurrency]].forEach(([name, amount, currency]) => {
    const printed = capitals(currency).slice(0, 3);
    if (numberOf(amount) > 0 && printed && printed !== invoiceCurrency) warnings.push(`${name} ${numberOf(amount)} is printed in ${printed}, not in ${invoiceCurrency || 'the invoice currency'} - it is put in ${printed}; check it on the Invoices tab.`);
  });
  if (!numberOf(shipment?.commissionPercent) && (numberOf(invoice.commissionAmount) || numberOf(shipment?.commissionAmount)) > 0) warnings.push(`Commission ${numberOf(invoice.commissionAmount) || numberOf(shipment?.commissionAmount)} ${invoiceCurrency} is printed as an amount - it is put as an amount on the Invoices tab.`);
  const terms = capitals(invoice.incoterm);
  if (/^(DDP|DAP|DPU|DAT|DDU|CIF|CIP|C ?& ?F|CFR|CNF|CPT)/.test(terms) && !numberOf(invoice.freight)) warnings.push(`The terms are ${terms} but no freight is printed - enter the freight on the Invoices tab, or the FOB will be too high.`);
  const iec = capitals(shipment?.exporter?.iec);
  if (iec && job.shipperIec && capitals(job.shipperIec) !== iec) warnings.push(`The papers are of IEC ${iec}, the exporter on the job is ${capitals(job.shipperIec)}.`);
  if ((shipment?.invoices || []).length > 1) warnings.push(`${shipment.invoices.length} invoices were read - a job takes the one you choose. The reading is kept: for the next invoice open this window again and press "Put in a new job".`);
  if (shipment?.hiddenNotes > 0) warnings.push(`${shipment.hiddenNotes} more line(s) are about the other invoices only - choose that invoice to see them.`);
  return warnings;
}
