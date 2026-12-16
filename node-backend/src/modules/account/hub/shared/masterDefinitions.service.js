import { addColumnIfMissing, createTableIfMissing } from '../../../../utils/db/sqlServer.js';
import { isNumericFieldType, isShownOnly, typeNameOf } from '../masters/masterRow.js';
import { awbChargeRules, chargeRuleRules, gstChargeRules, tdsPartyRules } from '../masters/masterRules.js';

// the currencies a charge rule can be in, named as the rule list shows them
const RULE_CURRENCIES = [
  'U.A.E. DIRHAMS',
  'Austrian Schilling',
  'Australian Dollar',
  'Canadian Dollar',
  'Swiss Franc',
  'Deutsche Mark',
  'Dirhams',
  'Danish Kroner',
  'Euro',
  'French Francs',
  'Pound Sterling',
  'Hong Kong Dollar',
  'Indian National Rupee',
  'Japanese Yen',
  'Dutch Guilder',
  'Norwegian Kroner',
  'New Zealand Dollar',
  'Swedish Kroner',
  'Singapore Dollar',
  'U. S. Dollar',
];

// Small accounting masters, one table each. A field is [key, label, type, required, options]; a type "select:A,B" lists
// its choices. The boxes, their order, sizes and lists follow the iCAFFE Accounts > Master screens. A field marked hide
// is a column other screens still read; it has no box here and is left as it is on Save.
export const MASTER_DEFINITIONS = {
  sac: {
    title: 'SAC Master',
    table: 'AccSacCodes',
    fields: [
      ['code', 'SAC Code', 'text', true, { max: 8 }],
      ['description', 'Description', 'text', true],
      ['gstRate', 'Rate', 'number', false, { dec: [4, 2] }],
      ['effectedFrom', 'Effected From', 'date'],
      ['remarks', 'Remarks', 'text', false, { hide: true }],
    ],
    buttons: ['save', 'modify', 'clear'],
    search: [{ label: 'Search by SAC Code or Description', keys: ['code', 'description'] }],
    grid: ['code', 'description'],
    unique: [['code'], 'This SAC Code is already there'],
    audit: true,
  },
  gstcharges: {
    title: 'GST Charges',
    table: 'AccGstCharges',
    fields: [
      ['chargeType', 'Charge Type', 'select:Taxable,Reimbursable', true],
      ['chargeName', 'Charge Name', 'text', true, { max: 100 }],
      ['awbChargeName', 'AWB Charge Name', 'text', false, { max: 50 }],
      ['iataCharge', 'IATA Charge', 'text', false, { max: 50 }],
      ['defaultAmount', 'Default Amount', 'number', false, { dec: [9, 2], def: 0 }],
      ['ruleNo', 'Rule No', 'number', false, { dec: [3, 0], def: 0 }],
      ['ledgerId', 'Income Head', 'ledger', true],
      ['expenseLedgerId', 'Expense Head', 'ledger'],
      ['sacCode', 'SAC Code', 'sac'],
      ['sacDescription', 'Description', 'derived', false, { of: 'sacCode' }],
      ['gstRate', 'GST Rate %', 'number', true, { dec: [5, 2], def: 0, lockWhen: ['chargeType', 'Reimbursable'] }],
      ['sgstInLedgerId', 'SGST In. Cr. Head', 'ledger', false, { lockWhen: ['chargeType', 'Reimbursable'] }],
      ['cgstInLedgerId', 'CGST In. Cr. Head', 'ledger', false, { lockWhen: ['chargeType', 'Reimbursable'] }],
      ['igstInLedgerId', 'IGST In. Cr. Head', 'ledger', false, { lockWhen: ['chargeType', 'Reimbursable'] }],
      ['sgstLedgerId', 'SGST Account Head', 'ledger', false, { lockWhen: ['chargeType', 'Reimbursable'] }],
      ['cgstLedgerId', 'CGST Account Head', 'ledger', false, { lockWhen: ['chargeType', 'Reimbursable'] }],
      ['igstLedgerId', 'IGST Account Head', 'ledger', false, { lockWhen: ['chargeType', 'Reimbursable'] }],
      ['printChargeName', 'Print Charge Name', 'text', false, { max: 100 }],
      ['chargeSequence', 'Charge Sequence', 'number', false, { dec: [2, 0], def: 0 }],
      ['disabled', 'Disabled', 'bool'],
      ['defaultDueAgent', 'Default DueAgent CHG.', 'bool'],
      ['partOfFreight', 'Part Of Freight', 'bool'],
      ['sat', 'SAT', 'bool'],
      ['percent', '%', 'number', false, { dec: [10, 3] }],
      ['rcm', 'Reverse Charge (RCM)', 'bool', false, { hide: true }],
      ['exempt', 'Exempt / Nil', 'bool', false, { hide: true }],
    ],
    buttons: ['save', 'modify', 'clear', 'print'],
    printLabel: 'Print Charges',
    search: [{ label: 'Search By Charge Name', keys: ['chargeName'], max: 20 }],
    grid: ['chargeType', 'chargeName', 'sacCode', 'gstRate', 'ledgerId', 'expenseLedgerId', 'disabled'],
    unique: [['chargeName'], 'This Charge Name is already there'],
    rules: gstChargeRules,
  },
  awbcharges: {
    title: 'eAirway Bill Charges (Airline wise)',
    table: 'AccAwbCharges',
    fields: [
      ['dueTo', 'Charge For', 'select:Due Carrier,Due Agent', true, { def: 'Due Carrier' }],
      ['chargeName', 'Charge Name', 'text', true, { max: 100 }],
      ['printChargeName', 'Print Charge Name', 'text', false, { max: 50 }],
      ['airline', 'Airline', 'suggest', true, { max: 100 }],
      ['iataCharge', 'IATA Charge', 'text', false, { max: 50 }],
      ['disabled', 'Disabled', 'bool'],
    ],
    buttons: ['save', 'modify', 'clear'],
    grid: ['dueTo', 'chargeName', 'printChargeName', 'airline', 'iataCharge', 'disabled'],
    unique: [['chargeName', 'airline'], 'This charge is already there for the airline'],
    rules: awbChargeRules,
  },
  chargetemplates: {
    title: 'Invoice Charge Template',
    table: 'AccChargeTemplates',
    fields: [
      [
        'invoiceKind',
        'Invoice',
        'select:Service,Reimbursable,TransportInvoice,Others,Debit Note,Credit Note,Consultancy,Bill Of Supply,CAN,OverSeas Agent',
        true,
      ],
      ['chargeName', 'Charge Name', 'text', true, { max: 100 }],
      ['templateName', 'Template Name', 'suggest', true, { max: 100 }],
      ['defaultAmount', 'Default Amount', 'number', false, { dec: [9, 2] }],
    ],
    buttons: ['save', 'modify', 'delete', 'clear'],
    grid: ['invoiceKind', 'templateName', 'chargeName', 'defaultAmount'],
  },
  chargerules: {
    title: 'Charge Rules',
    table: 'AccChargeRules',
    fields: [
      ['ruleNo', 'Rule No', 'number', false, { dec: [5, 0], locked: true }],
      ['ruleType', 'Type', 'select:Percentage,Specific Amount', true, { def: 'Percentage' }],
      [
        'applicableOn',
        'Applicable On',
        'suggest',
        true,
        { max: 50, seed: ['PER SHIPMENT', 'PER KG', 'PER CBM', 'PER CONTAINER', 'PER DOCUMENT', 'PERCENT OF VALUE'] },
      ],
      ['currency', 'Currency', 'select:' + RULE_CURRENCIES.join(','), false, { def: 'Indian National Rupee' }],
      ['rate', 'Rate', 'number', true, { dec: [5, 2] }],
      ['minAmount', 'Minimum', 'number', false, { dec: [9, 2] }],
      ['maxAmount', 'Maximum', 'number', false, { dec: [9, 2] }],
      ['ruleName', 'Rule Name', 'text', false, { hide: true }],
      ['chargeName', 'Charge', 'text', false, { hide: true }],
      ['basis', 'Basis', 'text', false, { hide: true }],
      ['mode', 'Mode', 'text', false, { hide: true }],
      ['ledgerId', 'Ledger', 'ledger', false, { hide: true }],
    ],
    buttons: ['save', 'modify', 'clear'],
    grid: ['ruleNo', 'ruleType', 'rate', 'applicableOn', 'currency', 'minAmount', 'maxAmount'],
    gridLabels: { ruleType: 'Rule Type', rate: 'Rule Rate', minAmount: 'Minimum Charge', maxAmount: 'Maximum Charge' },
    autoNumber: 'ruleNo',
    rules: chargeRuleRules,
  },
  items: {
    title: 'Item Master',
    table: 'AccItems',
    fields: [
      ['itemName', 'Item Name', 'text', true, { max: 50 }],
      ['itemCode', 'Item Code', 'text', false, { max: 20 }],
      ['ledgerId', 'Expense Account', 'ledger', true],
      ['sgstInLedgerId', 'SGST', 'ledger'],
      ['cgstInLedgerId', 'CGST', 'ledger'],
      ['igstInLedgerId', 'IGST', 'ledger'],
      ['gstRate', 'Rate', 'number', false, { dec: [5, 2] }],
      ['sacCode', 'SAC', 'sac', false, { max: 6, digits: true }],
      ['sgstOutLedgerId', 'SGST(output)', 'ledger', false, { group: 'FOR RCM' }],
      ['cgstOutLedgerId', 'CGST(output)', 'ledger'],
      ['igstOutLedgerId', 'IGST(output)', 'ledger'],
      ['unit', 'Unit', 'text', false, { hide: true }],
      ['rate', 'Rate', 'number', false, { hide: true }],
    ],
    buttons: ['save', 'modify', 'delete', 'clear'],
    search: [
      { label: 'Item Name', keys: ['itemName'] },
      { label: 'Expense Account', keys: ['ledgerId'] },
    ],
    grid: ['itemName', 'ledgerId'],
  },
  tdsparty: {
    title: 'TDS Party',
    table: 'AccTdsParties',
    fields: [
      [
        'partyType',
        'Party',
        'select:Airline,OtherIata,SubAgent,Shipper,Consignee/Supplier,Shipline,TieUp,OtherParty,Vendor,CFS',
        true,
      ],
      ['name', 'Name', 'text', true, { max: 200 }],
      ['pan', 'PAN No', 'text', false, { max: 15, upper: true }],
      ['rate', 'TDS Rate', 'number', true, { dec: [5, 2] }],
      ['surcharge', 'Surcharge', 'number', false, { dec: [5, 2] }],
      ['applyTds', 'Apply TDS', 'bool'],
      ['tdsNatureId', 'TDS Section', 'tdsnature'],
      [
        'certificates',
        'Lower rate certificates',
        'rows',
        false,
        {
          cols: [
            ['tdsNatureId', 'TDS Section', 'tdsnature', true],
            ['upperLimit', 'Upper Limit', 'number', false, { dec: [11, 2] }],
            ['invoiceLimit', 'Invoice Limit', 'number', false, { dec: [11, 2] }],
            ['rate', 'TDS Rate', 'number', false, { dec: [5, 2] }],
            ['certNo', 'Cert No', 'text', false, { max: 25 }],
            ['effectFrom', 'Effect From', 'date', true],
            ['effectTo', 'Effect To', 'date', true],
            ['remarks', 'Remarks', 'text', false, { max: 250 }],
          ],
        },
      ],
      ['ledgerId', 'Party Ledger', 'ledger', false, { hide: true }],
      ['lowerCertNo', 'Lower Deduction Cert. No', 'text', false, { hide: true }],
      ['validFrom', 'Valid From', 'date', false, { hide: true }],
      ['validTo', 'Valid To', 'date', false, { hide: true }],
      ['thresholdLimit', 'Threshold', 'number', false, { hide: true }],
    ],
    buttons: ['save', 'modify', 'clear', 'print'],
    search: [{ label: 'TDS PARTY', keys: ['name'], max: 20 }],
    grid: ['name', 'partyType', 'pan', 'rate', 'surcharge', 'enteredBy', 'createdAt', 'modifiedBy', 'updatedAt'],
    gridLabels: { name: 'Party Name', partyType: 'PartyType', createdAt: 'Entered Date', updatedAt: 'Modified Date' },
    rules: tdsPartyRules,
    audit: true,
  },
  depreciation: {
    title: 'Depreciation Rates',
    table: 'AccDepreciationRates',
    fields: [
      ['assetCategory', 'Asset Category', 'suggest', true, { max: 150 }],
      ['assetType', 'Asset Type', 'text', true, { max: 150 }],
      ['usefulLife', 'Useful Life', 'number', true, { dec: [4, 0] }],
      ['slmRate', 'Rate SLM', 'number', true, { dec: [5, 2] }],
      ['wdvRate', 'Rate WDV', 'number', true, { dec: [5, 2] }],
      ['itActRate', 'IT Act %', 'number', false, { hide: true }],
      ['ledgerId', 'Asset Ledger', 'ledger', false, { hide: true }],
    ],
    buttons: ['save', 'modify', 'delete', 'clear'],
    search: [{ label: 'Search by Asset Type', keys: ['assetType'] }],
    grid: ['assetCategory', 'assetType'],
  },
  chequebooks: {
    title: 'Cheque Book Management',
    table: 'AccChequeBooks',
    fields: [
      ['bankLedgerId', 'Bank', 'ledger', true],
      ['bookNo', 'Book No', 'text'],
      ['fromNo', 'From Cheque No', 'text', true],
      ['toNo', 'To Cheque No', 'text', true],
      ['issuedOn', 'Received On', 'date'],
      ['nextNo', 'Next Cheque No', 'text'],
      ['status', 'Status', 'select:IN USE,FINISHED,CANCELLED'],
      // the branch the cheque book was received at (Cheque Book Management, Add New Cheque(s))
      ['branchCode', 'Branch', 'text'],
    ],
  },
  jobclosing: {
    title: 'Job Closing',
    table: 'AccJobClosings',
    fields: [
      ['jobNo', 'Job No', 'text', true],
      ['jobType', 'Job Type', 'select:AIR EXPORT,AIR IMPORT,SEA EXPORT,SEA IMPORT,CUSTOMS,OTHER'],
      ['closedOn', 'Closed On', 'date', true],
      ['closedBy', 'Closed By', 'text'],
      ['remarks', 'Remarks', 'text'],
      // who opened a closed job again, when, and the remark typed (Job Closing, Open)
      ['openedBy', 'Opened By', 'text'],
      ['openedOn', 'Opened On', 'date'],
      ['openRemarks', 'Open Remarks', 'text'],
    ],
  },
  approvals: {
    title: 'Approval System',
    table: 'AccApprovalRules',
    fields: [
      [
        'voucherType',
        'Voucher Type',
        'select:PAYMENT,RECEIPT,JOURNAL,PURCHASE,SALES,CONTRA,DEBIT NOTE,CREDIT NOTE',
        true,
      ],
      ['fromAmount', 'Amount From', 'number'],
      ['toAmount', 'Amount To', 'number'],
      ['approverName', 'Approver', 'text', true],
      ['level', 'Level', 'number'],
    ],
  },
};

export { isNumericFieldType };

const columnTypeOf = (type) => {
  if (isNumericFieldType(type)) return 'FLOAT';
  return typeNameOf(type) === 'bool' ? 'TINYINT' : 'NVARCHAR(MAX)';
};

const readyMasters = new Set();

/** Creates the master's table (and any column added to its definition since) the first time; answers its definition. */
export async function ensureMasterTable(kind) {
  const master = MASTER_DEFINITIONS[kind];
  if (readyMasters.has(kind)) return master;
  const columns = master.fields
    .filter(([, , type]) => !isShownOnly(type))
    .map(([key, , type]) => [key, columnTypeOf(type)]);
  if (master.audit) columns.push(['enteredBy', 'NVARCHAR(100)'], ['modifiedBy', 'NVARCHAR(100)']);
  await createTableIfMissing(
    master.table,
    `id INT IDENTITY(1,1) PRIMARY KEY, ${columns.map(([key, columnType]) => key + ' ' + columnType).join(', ')},
    isActive TINYINT DEFAULT 1, createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  // a column added to the definition since the table was made
  for (const [key, columnType] of columns) await addColumnIfMissing(master.table, key, columnType);
  readyMasters.add(kind);
  return master;
}
