import { ctxCode } from '../components/JobEntry/Tabs/JobHeaderTabParts/ctxCodes.js';

// How a branch of a party reads in the lists of the job screens. Nearly every branch of the Party Master is named
// DEFAULT (that is how they came from iCAFFE), so the name alone does not tell one branch from another: the address does.

// one space, one comma: many old addresses have "PHASE-2 ,," in them
const cleaned = (value) => String(value ?? '').replace(/\s+/g, ' ').replace(/ ?,[ ,]*/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '');
const wordsOf = (text) => ` ${text.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()} `;

/** Street, city, state and PIN in one line; a city, state or PIN already written in the street is not repeated. */
export function branchAddressText(branch) {
  const parts = [branch?.address1, branch?.address2].map(cleaned).filter(Boolean);
  for (const value of [branch?.city, branch?.state, branch?.pinCode].map(cleaned)) {
    if (value && !wordsOf(parts.join(' ')).includes(wordsOf(value))) parts.push(value);
  }
  return parts.join(', ');
}

/** "2 - PUNE: PLOT NO. 54, SECTOR 18, GURUGRAM (06AAA...)"; the name is left out when it is only DEFAULT. */
export function branchLabel(branch) {
  const name = cleaned(branch?.branchName);
  const realName = name.toUpperCase() === 'DEFAULT' ? '' : name;
  const place = [realName, branchAddressText(branch)].filter(Boolean).join(': ') || 'no address in Party Master';
  const registrationNo = cleaned(branch?.gstin || branch?.regNo);
  return `${branch?.branchSrNo ?? ''} - ${place}${registrationNo ? ` (${registrationNo})` : ''}`;
}

/**
 * The options of a "Branch Sr. No" box, in the order of the Sr No. A Sr No kept on the job that the party no longer
 * has stays in the list, so opening an old job does not empty the box.
 */
export function branchSelectOptions(branches, currentSrNo, jobAddress1 = '') {
  const current = String(currentSrNo ?? '').trim();
  const onJob = lettersOf(jobAddress1);
  const options = (branches || [])
    .map((branch) => {
      const value = String(branch.branchSrNo);
      // The job carries this number with another address than the Party Master keeps under it (a branch taken from
      // DGFT, whose code the master has under another unit): the box says the job's address, not the master's
      const isOtherPlace = value === current && onJob && lettersOf(branch.address1) && !isSameStart(onJob, lettersOf(branch.address1));
      return { value, label: isOtherPlace ? `${value} - ${cleaned(jobAddress1)} (on this job; the Party Master has another address under ${value})` : branchLabel(branch) };
    })
    .sort((one, other) => one.value.localeCompare(other.value, 'en', { numeric: true }));
  if (current && !options.some((option) => option.value === current)) options.push({ value: current, label: `${current} (on this job)` });
  return options;
}

const lettersOf = (value) => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const SAME_START = 10; // letters that must agree for two address lines to be the same place
const isSameStart = (one, other) => one.slice(0, SAME_START) === other.slice(0, SAME_START);

const PAN_FORM = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN_FORM = /^[0-9]{2}[A-Z0-9]{13}$/;
const registrationText = (value) => String(value ?? '').toUpperCase().replace(/\s/g, '');

/**
 * The tax registration of a branch: { number, code }, code being ICEGATE's letter (G GSTIN, P PAN, A Aadhaar ...).
 * The master holds the type of only a few branches, so the number itself tells GSTIN and PAN apart. A branch without a
 * number goes with the PAN of its party (the IEC is the PAN too, except the old ones made of digits). The code is empty
 * when nothing tells the type: that is for the user to choose, not to guess.
 */
export function branchRegistration(branch, party) {
  const own = registrationText(branch?.gstin) || registrationText(branch?.regNo);
  if (!own) {
    const pan = [party?.panNumber, party?.taxId].map(registrationText).find((value) => PAN_FORM.test(value)) || '';
    return { number: pan, code: pan ? 'P' : '' };
  }
  const masterCode = ctxCode(branch?.ctxType);
  // the UIN of a government office or an embassy looks like a GSTIN: only the master can tell
  if (GSTIN_FORM.test(own)) return { number: own, code: ['O', 'D'].includes(masterCode) ? masterCode : 'G' };
  if (PAN_FORM.test(own)) return { number: own, code: 'P' };
  return { number: own, code: ['G', 'P', 'N'].includes(masterCode) ? '' : masterCode };
}

/** The state a GSTIN belongs to (its first two digits) from the State master; undefined when it is no GSTIN. */
export const stateOfGstin = (states, number) => (GSTIN_FORM.test(registrationText(number))
  ? (states || []).find((state) => state.taxCode && Number(state.taxCode) === Number(registrationText(number).slice(0, 2)))
  : undefined);

// only the Indian states have a GST number ("-" stands for the others, whose short codes repeat ours)
const GST_STATE_CODE = /^[0-9]{1,2}$/;

/**
 * The state an exporter's goods come from unless the user says otherwise: the State box of the exporter (code or name),
 * else the state of its GSTIN - many old addresses have a city or a wrong spelling in the State box.
 */
export function stateOfExporter(states, stateText, gstin) {
  const gstStates = (states || []).filter((state) => GST_STATE_CODE.test(String(state.taxCode ?? '').trim()));
  const typed = cleaned(stateText).toUpperCase();
  const byText = typed && gstStates.find((state) => [state.stateCode, state.stateName].some((name) => cleaned(name).toUpperCase() === typed));
  return byText || stateOfGstin(gstStates, gstin);
}

/**
 * The job with its state of origin put right after the exporter's state changed from lastTaxCode to state. An empty box
 * is filled and one that showed the exporter's state moves along (to blank when the new state is not known: a box to
 * fill is better than the state of the exporter before). Any other state was chosen by hand - the goods may come from a
 * factory elsewhere - and stays.
 */
export function withStateOfOrigin(job, lastTaxCode, state) {
  const isEmpty = !job.stateOriginCode && !job.stateOriginName;
  const wasFollowing = Boolean(lastTaxCode && job.stateOriginCode) && Number(job.stateOriginCode) === Number(lastTaxCode);
  if (!isEmpty && !wasFollowing) return job;
  const stateOriginCode = state?.taxCode || '';
  const stateOriginName = state?.stateName || '';
  if ((job.stateOriginCode || '') === stateOriginCode && (job.stateOriginName || '') === stateOriginName) return job;
  return { ...job, stateOriginCode, stateOriginName };
}

// ---- what the Shipping Bill takes from the exporter's branch --------------------------------------------------------

export const SB_ADDRESS_LINE = 35;

// words of a text put on lines of `lineLength` characters; a word longer than a line is broken
function wrappedLines(text, lineLength) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ').filter(Boolean)) {
    let rest = word;
    while (rest.length > lineLength) {
      if (line) lines.push(line);
      lines.push(rest.slice(0, lineLength));
      line = '';
      rest = rest.slice(lineLength);
    }
    if (!line) line = rest;
    else if (line.length + 1 + rest.length <= lineLength) line += ` ${rest}`;
    else {
      lines.push(line);
      line = rest;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The two address lines of a branch as the Shipping Bill can carry them: 35 characters each. Lines that fit are kept
 * as the Party Master has them. When one is longer, the whole address is written again over the two lines, whole
 * words at a time, as iCAFFE does - before, the long line stayed in its box and the file cut it in the middle of a
 * word, leaving the second line as it was. `lost` is what did not fit in 70 characters ('' when all of it fits).
 */
export function addressInTwoLines(address1, address2, lineLength = SB_ADDRESS_LINE) {
  const first = String(address1 ?? '').trim();
  const second = String(address2 ?? '').trim();
  if (first.length <= lineLength && second.length <= lineLength) return { address1: first, address2: second, lost: '' };
  const lines = wrappedLines(`${first} ${second}`.replace(/\s+/g, ' ').trim(), lineLength);
  return { address1: lines[0] || '', address2: lines[1] || '', lost: lines.slice(2).join(' ') };
}

/** What the operator is told when a part of the address had no room on the two lines. */
export const addressLostMessage = (lost) => (lost
  ? `The exporter's address is longer than the two lines of the Shipping Bill (35 characters each). Left out: "${lost}" - check Address 1 and 2.`
  : '');

/**
 * The AD code of an exporter that has only one (the same code kept twice counts as one), else ''. With several
 * different codes none is picked: the operator chooses the bank of this shipment from the list.
 */
const adCodeText = (value) => String(value ?? '').trim().toUpperCase();
const adCodesOf = (adCodes) => [...new Set((adCodes || []).map((row) => adCodeText(row?.adCode)).filter(Boolean))];

export function onlyAdCode(adCodes) {
  const codes = adCodesOf(adCodes);
  return codes.length === 1 ? codes[0] : '';
}

/**
 * The AD code of the job once an exporter is picked from the Party Master. The exporter's single code wins; else
 * the code already on the job stays only when it is one of this exporter's own codes; else none. So the code of the
 * exporter chosen before is never carried on to another exporter's Shipping Bill.
 */
export function adCodeForExporter(adCodes, codeOnJob) {
  const single = onlyAdCode(adCodes);
  if (single) return single;
  const current = adCodeText(codeOnJob);
  return current && adCodesOf(adCodes).includes(current) ? current : '';
}

/** What the operator is told when the AD code on the job was not this exporter's ('' when nothing changed). */
export function adCodeChangeMessage(adCodes, codeOnJob) {
  const before = adCodeText(codeOnJob);
  const after = adCodeForExporter(adCodes, codeOnJob);
  if (!before || before === after) return '';
  return after
    ? `AD Code ${before} is not this exporter's - changed to ${after}, the AD code in the Party Master.`
    : `AD Code ${before} is not in this exporter's Party Master - it was removed. Choose or type the AD code of this shipment.`;
}

// a long address goes on to a second line instead of making the list wider than the screen
export const BRANCH_LIST_CLASS = 'tw:max-w-[min(92vw,640px)]';

const addressKey = (branch) => [branch?.address1, branch?.city, branch?.pinCode].map((part) => String(part || '').toUpperCase().replace(/[^A-Z0-9]/g, '')).join('|');
const MIN_ADDRESS_KEY = 8; // two bars and a few letters: an empty address repeats nothing

/**
 * The branches of a party whose address is already there under another serial number, as [first, repeat] pairs.
 * Seen on the live Party Master (26-Dec-2026): 344 exporters have such repeats, and after a repeat the serial numbers
 * no longer follow DGFT's branch codes (one exporter's Gurgaon unit was 14 here and 7 in DGFT).
 */
export function repeatedBranches(branches) {
  const first = new Map();
  const pairs = [];
  for (const branch of branches || []) {
    const key = addressKey(branch);
    if (key.length < MIN_ADDRESS_KEY) continue;
    if (first.has(key)) pairs.push([String(first.get(key)), String(branch.branchSrNo)]);
    else first.set(key, branch.branchSrNo);
  }
  return pairs;
}

/** What the operator is told when the exporter picked has such repeats; '' when it has none. */
export function repeatedBranchMessage(branches) {
  const pairs = repeatedBranches(branches);
  if (!pairs.length) return '';
  const shown = pairs.slice(0, 3).map(([one, other]) => `${one} and ${other}`).join(', ');
  return `This exporter has ${pairs.length} branch address(es) entered twice in the Party Master (branch ${shown}${pairs.length > 3 ? ' ...' : ''}), so its branch codes may not be DGFT's. Check the Branch Code with the DGFT button before filing.`;
}

/**
 * The rows of a list that hold every word typed, each with its place in the whole list ({ row, index }) - so a row
 * chosen in the narrowed list is still the same row of the full one. textOf(row) is the text a row is searched in;
 * capitals, commas and extra spaces make no difference. Nothing typed gives every row.
 */
export function rowsWithWords(rows, typed, textOf) {
  const plain = (value) => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const words = plain(typed).split(' ').filter(Boolean);
  const all = (Array.isArray(rows) ? rows : []).map((row, index) => ({ row, index }));
  if (!words.length) return all;
  return all.filter(({ row }) => {
    const text = ` ${plain(textOf(row))} `;
    return words.every((word) => text.includes(word));
  });
}

