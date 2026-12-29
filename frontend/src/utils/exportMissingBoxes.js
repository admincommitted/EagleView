// Which must-fill boxes of an export job are still empty, tab by tab - the number on the tab strip and its tooltip.
// A tab that is not open has no boxes on the screen, so this is read from the job itself. It follows the boxes the
// screen marks as must-fill on every job: the SB Header's and the invoice form's red boxes, and the item form's own
// must-fill list, and the two header boxes that are must-fill only on some jobs: the NFEI category of an NFEI job and
// the Drawback A/C No of a job with drawback items. (The ETP window's boxes are marked when it is open, not counted.)
// It points to where to look; VALIDATE JOB stays the full check.

const isBlank = (value) => String(value ?? '').trim() === '';
const isZero = (value) => !(parseFloat(value) > 0);

// the SB Header. A name-and-code pair is one line, and it is the code that counts: the code is what goes to customs,
// and a name typed without one (a port that is not in the list) still has its code to fill.
const HEADER_BOXES = [
  ['Location (Port)', 'customsPortCode'],
  ['CHA No.', 'chaNo'],
  ['Exporter', 'shipperName'],
  ['GSTIN No', 'shipperGstin'],
  ['Exporter Address 1', 'shipperAddress1'],
  ['Exporter PinCode', 'shipperPin'],
  ['Consignee Name', 'consigneeName'],
  ['Consignee Address 1', 'consigneeAddress1'],
  ['Loading Port', 'loadingPortCode'],
  ['Country Of Destination', 'destCountryCode'],
  ['Destination Port', 'destPortCode'],
  ['State Origin', 'stateOriginCode'],
  ['Country Of Discharge', 'discCountryCode'],
  ['Discharge Port', 'discPortCode'],
  ['Nature Of Cargo', 'natureOfCargo'],
];

// the header boxes that are must-fill on some jobs only, each with the rule the SB Header itself marks it by
const SOMETIMES_HEADER_BOXES = [
  ['NFEI Category', 'nfeiCategory', (job) => /^y/i.test(String(job.nfeiFlag ?? '').trim())],
  ['Drawback A/C No', 'drawbackAcNo', (job, { hasDrawback }) => Boolean(hasDrawback)],
];

const emptyHeaderBoxes = (job, facts) => [
  ...HEADER_BOXES.filter(([, key]) => isBlank(job[key])),
  ...SOMETIMES_HEADER_BOXES.filter(([, key, isNeeded]) => isNeeded(job, facts) && isBlank(job[key])),
].map(([label]) => label);

function emptyInvoiceBoxes(invoice) {
  const empty = [];
  if (isBlank(invoice.no || invoice.invoiceNo)) empty.push('Invoice No');
  if (isBlank(invoice.date || invoice.invoiceDate)) empty.push('Invoice Date');
  if (isZero(invoice.value || invoice.invoiceValue)) empty.push('Inv. Value');
  if (isBlank(invoice.currency) || isZero(invoice.exchRate || invoice.exchangeRate)) empty.push('Curr / Rate');
  if (isBlank(invoice.pymtNature)) empty.push('Pymt. Nature');
  return empty;
}

// the item form's must-fill boxes; "number" ones need more than 0, and IGST Status still on "Select" is not chosen
export const ITEM_MUST_FILL = [
  { key: 'scheme', label: 'Scheme' },
  { key: 'ritc', label: 'RITC' },
  { key: 'desc', label: 'Description' },
  { key: 'qty', label: 'Qty', number: true },
  { key: 'unit', label: 'Qty Unit' },
  { key: 'per', label: 'Per', number: true },
  { key: 'rate', label: 'Rate', number: true },
  { key: 'rateUnit', label: 'Rate UQC' },
  { key: 'endUse', label: 'End Use' },
  { key: 'igstPayStatus', label: 'IGST Status' },
  // goods exported against payment of IGST must say how much was paid: the rate, which works out the amount.
  // An invoice that prints no IGST leaves it empty, and a shipping bill with status P and no IGST is refused.
  { key: 'igstRate', label: 'IGST Rate %', number: true, when: (form) => paysIgst(form) },
  { key: 'stateCode', label: 'Source State' },
  { key: 'districtCode', label: 'District' },
];

const paysIgst = (form) => /\(P\)|^P$/i.test(String(form.igstPayStatus || '').trim());

const isEmptyItemBox = ({ key, number, when }, form) => {
  if (when && !when(form)) return false;
  // the amount typed by hand (IGST Based On: MANUAL) says it as well as a rate does
  if (key === 'igstRate') return isZero(form.igstRate) && isZero(form.igstAmt);
  if (number) return isZero(form[key]);
  return isBlank(form[key]) || (key === 'igstPayStatus' && form[key] === 'Select');
};

export const NO_INVOICE = 'No invoice yet';
export const NO_ITEM = 'No item yet';

/** the labels of the must-fill boxes of an item (as the item form holds it) that are still empty */
export const emptyItemBoxes = (form) => ITEM_MUST_FILL.filter((box) => isEmptyItemBox(box, form || {})).map((box) => box.label);

/**
 * { header, invoices, items }: for each tab the list of its empty must-fill boxes, by name. `formOf(item)` turns a
 * row of the item list into what the item form holds (formFromItem); without it the rows are read as they are.
 * `facts.hasDrawback`: the job has drawback items (as the SB Header sees it), so the Drawback A/C No is needed.
 */
export function missingBoxes(exportData, items, formOf = (item) => item, facts = {}) {
  const job = exportData || {};
  const invoices = Array.isArray(job.invoices) ? job.invoices : [];
  const rows = Array.isArray(items) ? items : [];
  // a job with no invoice or no item has that still to do: the blank form of a new one is not marked on the screen
  return {
    header: emptyHeaderBoxes(job, facts),
    invoices: invoices.length
      ? invoices.flatMap((invoice, index) => emptyInvoiceBoxes(invoice || {}).map((label) => `Invoice ${index + 1}: ${label}`))
      : [NO_INVOICE],
    items: rows.length
      ? rows.flatMap((item) => {
        const form = formOf(item || {}) || {};
        return emptyItemBoxes(form).map((label) => `Item ${form.invSr || 1}/${form.itemSr || '?'}: ${label}`);
      })
      : [NO_ITEM],
  };
}

const SHOWN_IN_TOOLTIP = 12;

/** the tooltip of a tab's number: the first names, then how many more */
export function missingTooltip(names) {
  if (!names.length) return '';
  const more = names.length - SHOWN_IN_TOOLTIP;
  return ['Still to fill:', ...names.slice(0, SHOWN_IN_TOOLTIP), ...(more > 0 ? [`+ ${more} more`] : [])].join('\n');
}
