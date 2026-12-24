import { Op } from 'sequelize';
import { ConflictError } from '../../../core/http/index.js';
import {
  CustomerContract,
  ExportDrawback,
  ExportInvoice,
  ExportItem,
  ExportJob,
  HawbStock,
  ImportInvoice,
  ImportItem,
  ImportJob,
  License,
} from '../../../models/index.js';

// A master row that jobs already use must stay: a job keeps only its id or code, so a deleted party leaves old BEs / SBs
// without a name and address, and a deleted currency or tariff line leaves them without a rate.
const IMPORT_PARTY_FIELDS = ['importerPartyId', 'supplierPartyId', 'buyerPartyId', 'notifyPartyId', 'subagentPartyId'];
const IMPORT_CURRENCY_FIELDS = ['invoiceCurrency', 'miscCurrency', 'hssCurrency'];
const EXPORT_CURRENCY_FIELDS = ['currency', 'freightCurr', 'insuranceCurr', 'commissionCurr', 'packingCurr'];
const EXPORT_PORT_FIELDS = ['customsPort', 'customsPortCode', 'loadingPortCode', 'discPortCode', 'destPortCode'];

const text = (value) => String(value ?? '').trim();
const anyOf = (fields, value) => ({ [Op.or]: fields.map((field) => ({ [field]: value })) });

const partyUses = (party) => [
  [ImportJob, anyOf(IMPORT_PARTY_FIELDS, String(party.id)), 'an import job'],
  [ExportJob, anyOf(['shipperId', 'consigneeId'], party.id), 'an export job'],
  [License, { partyId: party.id }, 'a licence'],
  [CustomerContract, { partyId: party.id }, 'a contract'],
  [HawbStock, { partyId: party.id }, 'the HAWB stock'],
];
const currencyUses = ({ currencyCode }) => [
  [ImportInvoice, anyOf(IMPORT_CURRENCY_FIELDS, currencyCode), 'an import invoice'],
  [ExportInvoice, anyOf(EXPORT_CURRENCY_FIELDS, currencyCode), 'an export invoice'],
];
const tariffUses = ({ hsnCode }) => [
  [ImportItem, anyOf(['cth', 'ritc'], hsnCode), 'an item of an import job'],
  [ExportItem, { ritc: hsnCode }, 'an item of an export job'],
];
const drawbackUses = ({ schemeCode, tariffItem }) => {
  // the code with its suffix (610901B); older rows have the tariff item alone
  const dbkNo = text(schemeCode) || text(tariffItem);
  return dbkNo ? [[ExportDrawback, { dbkNo }, 'the drawback of an export job']] : [];
};
// the Items tab keeps "19 - DRAWBACK (DBK)", files only the code
const schemeUses = ({ code }) => [
  [
    ExportItem,
    { scheme: { [Op.or]: [code, { [Op.like]: `${code} %` }, { [Op.like]: `${code}-%` }] } },
    'an item of an export job',
  ],
];
const portUses = ({ portCode }) => [
  [ImportJob, { portCode }, 'an import job'],
  [ExportJob, anyOf(EXPORT_PORT_FIELDS, portCode), 'an export job'],
];

const PARTY_CHECK = { what: 'Party', name: 'name', key: 'id', uses: partyUses };
const CHECKS = {
  parties: PARTY_CHECK,
  shippers: PARTY_CHECK,
  consignees: PARTY_CHECK,
  agents: PARTY_CHECK,
  subagents: PARTY_CHECK,
  currencies: { what: 'Currency', name: 'currencyCode', key: 'currencyCode', uses: currencyUses },
  tariffheaders: { what: 'Tariff line', name: 'hsnCode', key: 'hsnCode', uses: tariffUses },
  drawbacks: { what: 'Drawback code', name: 'schemeCode', uses: drawbackUses, canSwitchOff: true },
  schemecodes: { what: 'Scheme code', name: 'code', key: 'code', uses: schemeUses, canSwitchOff: true },
  ports: { what: 'Port', name: 'portCode', key: 'portCode', uses: portUses, canSwitchOff: true },
};

const jobOf = (row, Model) => (Model === ImportJob || Model === ExportJob ? ` (${row.jobNo || row.id})` : '');

/** 409 when a job, licence or contract uses this master row. Categories without a check are left as they are. */
export async function checkMasterNotInUse(category, row) {
  const check = Object.hasOwn(CHECKS, category) ? CHECKS[category] : null;
  if (!check || !row) return;
  if (check.key && !text(row[check.key])) return;
  for (const [Model, where, place] of check.uses(row)) {
    const used = await Model.findOne({ where, raw: true });
    if (!used) continue;
    const error =
      `Not deleted: ${check.what} ${text(row[check.name])} is used in ${place}${jobOf(used, Model)}.` +
      (check.canSwitchOff ? ' Switch it off (Active) instead.' : ' It has to stay for the old jobs.');
    throw new ConflictError(error, { body: { success: false, inUse: true, error } });
  }
}
