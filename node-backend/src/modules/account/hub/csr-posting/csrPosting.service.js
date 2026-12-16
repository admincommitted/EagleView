import { createVoucher } from '../../voucher/voucher.service.js';
import { deleteVoucher } from '../voucher-changes/voucherChanges.service.js';
import { runSql, selectRows, selectRowsOrEmpty } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { ensureCsrPostingsTable, ensureVoucherEntryTable } from '../shared/hubTables.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { listOf } from '../ledgers/ledgerAccountRules.js';
import { csrItemsOf } from './csrSource.service.js';
import {
  CSR_SCREEN,
  GST_BLOCKS,
  PARTY_TYPES,
  cleanCsrHeader,
  csrPostingOf,
  csrProblem,
  csrTotalsOf,
  fortnightOf,
  gstKey,
  partiesOf,
} from './csrPostingRules.js';

// CSR Posting, as on iCAFFE: the AWBs of a fortnight are shown party by party (airline, or the IATA agent on the
// AWB) as the freight side's Cargo Sales Report works them out; the AWBs picked are posted as one CSR - a journal,
// through the service every other screen posts with. A party can have several CSRs in a fortnight; an AWB goes into
// one only. A row of AccCsrPostings remembers which AWBs a CSR covered; the voucher's row in AccVoucherEntry has
// screen 'csr'. The AWBs themselves are only read.

// the voucher number of a CSR whose branch has no number series
const NUMBER_PREFIX = 'CSR';
// shown for the voucher no of a CSR whose voucher belongs to a branch outside the top bar's
const OTHER_BRANCH_VOUCHER = '(voucher of another branch)';
// the accounts the screen offers by themselves the first time, by the names iCAFFE shows beside the lines
const NAMED_ACCOUNTS = {
  dueAgentLedgerId: 'AWB CHARGES INCOME',
  freightDifferenceLedgerId: 'INCENTIVE RECEIVED',
  tdsContractLedgerId: 'TDS ON CONTRACTOR',
};
// the GST Charges master's charge whose rate is the GST on the freight (iCAFFE asks for the rate of 'FREIGHT')
const FREIGHT_CHARGES = ['FREIGHT', 'AIR FREIGHT'];
const ACCOUNT_KEYS = [
  'prepaidLedgerId',
  'dueAgentLedgerId',
  'freightDifferenceLedgerId',
  'tdsCommLedgerId',
  'tdsContractLedgerId',
  ...GST_BLOCKS.flatMap((block) => ['Igst', 'Sgst', 'Cgst'].map((head) => gstKey(block, head, 'LedgerId'))),
];

const asRefusal = (error) => (error.statusCode || error.status ? error : badRequest(error.message));
const marks = (values) => values.map(() => '?').join(',');
const upper = (value) =>
  String(value || '')
    .trim()
    .toUpperCase();

// every CSR posted for a fortnight, to airlines and to IATA agents alike, with the AWBs it covers: an AWB goes
// into one CSR only
async function postingsOf(period) {
  await ensureCsrPostingsTable();
  const rows = await selectRows(
    `SELECT c.id, c.partyType, c.partyKey, c.branchCode, c.partyLedgerId, c.postingDate, c.dueToAirline, c.awbs, c.voucherId, v.voucherNumber
       FROM AccCsrPostings c LEFT JOIN Vouchers v ON v.id = c.voucherId
      WHERE c.csrPeriod = ? ORDER BY c.id`,
    [period],
  );
  return rows.map((row) => ({ ...row, awbIds: listOf(row.awbs, []).map((awb) => Number(awb.id)) }));
}

// the account of a party: the one its last CSR was posted to, else the ledger of the same name
async function partyAccountsOf(partyType, parties) {
  const accounts = new Map();
  if (!parties.length) return accounts;
  const names = [...new Set(parties.map((party) => upper(party.partyName)).filter(Boolean))];
  const named = names.length
    ? await selectRows(`SELECT id, name FROM AccountLedgers WHERE upper(name) IN (${marks(names)})`, names)
    : [];
  for (const party of parties) {
    const ledger = named.find((entry) => upper(entry.name) === upper(party.partyName));
    if (ledger) accounts.set(party.partyKey, Number(ledger.id));
  }
  const used = await selectRows('SELECT partyKey, partyLedgerId FROM AccCsrPostings WHERE partyType = ? ORDER BY id', [
    partyType,
  ]);
  for (const row of used) if (Number(row.partyLedgerId)) accounts.set(row.partyKey, Number(row.partyLedgerId));
  return accounts;
}

// the accounts beside the lines as the screen first shows them: those of the last CSR posted, else the ledgers that
// carry the names iCAFFE uses
async function accountDefaults() {
  const last = (await selectRows('SELECT TOP 1 header FROM AccCsrPostings ORDER BY id DESC'))[0];
  const lastHeader = last ? listOf(last.header, {}) : {};
  const defaults = Object.fromEntries(ACCOUNT_KEYS.map((key) => [key, Number(lastHeader[key]) || null]));
  const wanted = Object.entries(NAMED_ACCOUNTS).filter(([key]) => !defaults[key]);
  if (wanted.length) {
    const names = wanted.map(([, name]) => name);
    const ledgers = await selectRows(
      `SELECT id, name FROM AccountLedgers WHERE upper(name) IN (${marks(names)})`,
      names,
    );
    for (const [key, name] of wanted) {
      const ledger = ledgers.find((entry) => upper(entry.name) === name);
      if (ledger) defaults[key] = Number(ledger.id);
    }
  }
  return defaults;
}

// the GST rate on the freight, from the GST Charges master; 0 when it has no such charge (the amounts are then typed)
async function freightGstRate() {
  const charges = await selectRowsOrEmpty(
    `SELECT chargeName, gstRate FROM AccGstCharges WHERE upper(chargeName) IN (${marks(FREIGHT_CHARGES)})`,
    FREIGHT_CHARGES,
  );
  const found = FREIGHT_CHARGES.map((name) => charges.find((charge) => upper(charge.chargeName) === name)).find(
    Boolean,
  );
  return found ? Number(found.gstRate) || 0 : 0;
}

/**
 * The parties of a fortnight with their AWBs, posted and unposted. Each party carries the account it is likely to
 * be posted to, its posted CSRs and how many of its AWBs are not posted yet; `defaults` are the accounts beside the
 * lines and `freightGstRate` the rate the GST on the freight is worked out with.
 */
export async function csrParties(query, scopeWhere) {
  const partyType = PARTY_TYPES.includes(query && query.partyType) ? query.partyType : '';
  const fortnight = fortnightOf(query && query.period);
  if (!partyType) throw badRequest('Select Party Type');
  if (!fortnight) throw badRequest('Select For Month and the fortnight');
  const { parties, otherCurrency } = partiesOf(await csrItemsOf(fortnight.period, scopeWhere), partyType);
  const postings = await postingsOf(fortnight.period);
  // the CSR an AWB is in, whichever party it was posted to
  const postingOfAwb = new Map(postings.flatMap((row) => row.awbIds.map((awbId) => [awbId, row.id])));
  const accounts = await partyAccountsOf(partyType, parties);
  return {
    ...fortnight,
    partyType,
    otherCurrency,
    defaults: await accountDefaults(),
    freightGstRate: await freightGstRate(),
    parties: parties.map((party) => {
      const csrs = postings.filter((row) => row.partyType === partyType && row.partyKey === party.partyKey);
      const awbs = party.awbs.map((awb) => ({ ...awb, postingId: postingOfAwb.get(awb.id) || null }));
      return {
        ...party,
        partyLedgerId: accounts.get(party.partyKey) || null,
        awbs,
        csrCount: csrs.length,
        unpostedCount: awbs.filter((awb) => !awb.postingId).length,
        postings: csrs.map((row) => ({
          id: row.id,
          voucherId: row.voucherId,
          voucherNumber: row.voucherNumber || OTHER_BRANCH_VOUCHER,
          postingDate: row.postingDate,
          dueToAirline: row.dueToAirline,
          awbCount: row.awbIds.length,
        })),
      };
    }),
  };
}

/** A posted CSR as the screen shows it: its boxes, its AWBs as they were posted, its sums and its voucher. */
export async function getCsrPosting(postingId) {
  await ensureCsrPostingsTable();
  const row = (await selectRows('SELECT * FROM AccCsrPostings WHERE id = ?', [Number(postingId) || 0]))[0];
  if (!row) throw notFound('CSR not found');
  // read within the branches of the top bar: the voucher of another branch is not found, the CSR is posted all the same
  const voucher = (await selectRows('SELECT id, voucherNumber, status FROM Vouchers WHERE id = ?', [row.voucherId]))[0];
  const header = cleanCsrHeader(listOf(row.header, {}));
  const awbs = listOf(row.awbs, []);
  return {
    posting: {
      id: row.id,
      voucherId: row.voucherId,
      voucherNumber: voucher ? voucher.voucherNumber : OTHER_BRANCH_VOUCHER,
      voucherStatus: voucher ? voucher.status || 'Pending' : '',
      enteredBy: row.enteredBy,
      createdAt: row.createdAt,
    },
    header,
    awbs,
    totals: csrTotalsOf(
      header,
      awbs.reduce((total, awb) => total + (Number(awb.prepaid) || 0), 0),
    ),
  };
}

// the CSR as the screen sends it: its AWBs read again from the freight side, checked, with the lines it posts
async function preparedCsr(body, scopeWhere) {
  const header = cleanCsrHeader(body && body.header);
  let awbs = [];
  if (header.partyType && header.period) {
    const { parties } = partiesOf(await csrItemsOf(header.period, scopeWhere), header.partyType);
    const party = parties.find((entry) => entry.partyKey === header.partyKey);
    awbs = party ? party.awbs.filter((awb) => header.awbIds.includes(awb.id)) : [];
    if (party) header.partyName = party.partyName;
    if (header.partyKey && awbs.length !== header.awbIds.length) {
      throw badRequest('An AWB picked is no longer with this party in the fortnight - select the month again');
    }
    // an AWB goes into one CSR only, whichever party it was posted to
    const taken = new Set((await postingsOf(header.period)).flatMap((row) => row.awbIds));
    const already = awbs.find((awb) => taken.has(awb.id));
    if (already) {
      throw badRequest('AWB ' + already.awbNumber + ' is already in a posted CSR - leave it out, or delete that CSR');
    }
  }
  const problem = csrProblem(header, awbs);
  if (problem) throw badRequest(problem);
  return { header, awbs, posted: csrPostingOf(header, awbs) };
}

/** Preview: what Post CSR would write, with the names of the accounts; nothing is saved. */
export async function previewCsrPosting(body, scopeWhere) {
  await ensureCsrPostingsTable();
  const { posted } = await preparedCsr(body, scopeWhere);
  const ids = [...new Set(posted.details.map((line) => line.ledgerId))];
  const names = await selectRows(`SELECT id, name FROM AccountLedgers WHERE id IN (${marks(ids)})`, ids);
  const nameOf = (id) => (names.find((ledger) => Number(ledger.id) === Number(id)) || {}).name || '';
  return {
    lines: posted.details.map((line) => ({ ...line, ledgerName: nameOf(line.ledgerId) })),
    totals: posted.totals,
    narration: posted.narration,
  };
}

/** Post CSR: the journal of the party's CSR for the fortnight, and the row that remembers its AWBs. */
export async function createCsrPosting(body, user, scopeWhere) {
  await ensureCsrPostingsTable();
  await ensureVoucherEntryTable();
  const { header, awbs, posted } = await preparedCsr(body, scopeWhere);
  const type = (await selectRows("SELECT TOP 1 id FROM VoucherTypes WHERE baseType = 'Journal' ORDER BY id"))[0];
  if (!type) throw badRequest('Voucher type "Journal" is missing - add it in Masters first');
  const voucherBody = {
    voucherTypeId: type.id,
    voucherNumber: '',
    date: header.postingDate,
    narration: posted.narration,
    refNo: posted.refNo,
    branchCode: header.branchCode,
    ownBranch: header.branchCode,
    division: header.division,
    details: posted.details,
    allocations: [],
  };
  try {
    const saved = await createVoucher(voucherBody, user, async (voucher, transaction) => {
      const stamp = nowIso();
      if (!String(voucher.voucherNumber || '').trim()) {
        const number = NUMBER_PREFIX + '/' + voucher.id;
        await runSql('UPDATE Vouchers SET voucherNumber = ? WHERE id = ?', [number, voucher.id], transaction);
      }
      await runSql(
        'INSERT INTO AccVoucherEntry (voucherId, screen, referenceNo, entries, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?)',
        [
          voucher.id,
          CSR_SCREEN,
          header.partyInvoiceNo,
          JSON.stringify({ partyType: header.partyType, period: header.period, partyKey: header.partyKey }),
          user.name || null,
          stamp,
          stamp,
        ],
        transaction,
      );
      await runSql(
        'INSERT INTO AccCsrPostings (partyType, partyKey, partyName, csrPeriod, branchCode, partyLedgerId, postingDate, dueToAirline, awbs, header, voucherId, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          header.partyType,
          header.partyKey,
          header.partyName,
          header.period,
          header.branchCode,
          header.partyLedgerId,
          header.postingDate,
          posted.totals.dueToAirline,
          JSON.stringify(awbs),
          JSON.stringify(header),
          voucher.id,
          user.name || null,
          stamp,
          stamp,
        ],
        transaction,
      );
    });
    const made = (await selectRows('SELECT id FROM AccCsrPostings WHERE voucherId = ?', [saved.data.id]))[0];
    return { id: made ? made.id : null, voucherId: saved.data.id };
  } catch (error) {
    throw asRefusal(error);
  }
}

/** Delete CSR: its voucher goes out of the books and its AWBs can be posted again. */
export async function deleteCsrPosting(postingId, userName) {
  await ensureCsrPostingsTable();
  const row = (await selectRows('SELECT id, voucherId FROM AccCsrPostings WHERE id = ?', [Number(postingId) || 0]))[0];
  if (!row) throw notFound('CSR not found');
  // a voucher that is no longer in the books leaves only the row to remove
  const voucher = (await selectRows('SELECT id FROM Vouchers WHERE id = ?', [row.voucherId]))[0];
  if (voucher) await deleteVoucher(row.voucherId, userName);
  await runSql('DELETE FROM AccCsrPostings WHERE id = ?', [row.id]);
}
