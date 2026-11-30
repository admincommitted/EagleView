// Sales module (logistics / freight forwarding) - tables, lists and who-sees-what: sales persons and the customer's sales
// profile (KAM, prospect / customer, industry, potential, lanes, contacts).
// Tables are made on first use (ensure). The accounts ledger stays the customer's master for billing; the sales profile
// sits beside it (ledgerId) - or stands alone for a prospect, until it is billed.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';
import { allowedFor } from '../../middlewares/branchScope.middleware.js';
import { createIndexIfMissing, createTableIfMissing } from '../db/sqlServer.js';

const q = (sql, p = [], t) => sequelize.query(sql, { replacements: p, type: QueryTypes.SELECT, transaction: t });
const x = (sql, p = [], t) => sequelize.query(sql, { replacements: p, transaction: t });
const now = () => new Date().toISOString();
const INDIA_OFFSET_MS = 19800000; // +05:30
const today = () => new Date(Date.now() + INDIA_OFFSET_MS).toISOString().slice(0, 10); // India date

// ---- fixed lists (the editable ones are in SalesLookups) ----
const CUSTOMER_STATUS = [
  ['PROSPECT', 'Prospect', 'Not billed yet - being worked on'],
  ['ACTIVE', 'Active customer', 'Billed / shipping with us'],
  ['ON_HOLD', 'On hold', 'Business paused (credit, dispute, season)'],
  ['LOST', 'Lost', 'Moved to a competitor / closed'],
  ['BLOCKED', 'Blocked', 'Do not quote (blacklisted / bad payment)'],
];
const CUSTOMER_TYPES = [
  ['EXPORTER', 'Exporter / shipper'],
  ['IMPORTER', 'Importer / consignee'],
  ['EXIM', 'Exporter + importer'],
  ['FORWARDER', 'Forwarder / co-loader (trade partner)'],
  ['CHA', 'Customs broker (CHA)'],
  ['OVERSEAS_AGENT', 'Overseas agent'],
  ['NOMINATION', 'Nominated by overseas agent'],
  ['ECOMMERCE', 'E-commerce / courier'],
  ['GOVT', 'Government / PSU'],
  ['OTHER', 'Other'],
];
const SEGMENTS = [
  ['KEY', 'Key account'],
  ['REGULAR', 'Regular'],
  ['OCCASIONAL', 'Occasional'],
  ['NEW', 'New / first shipments'],
];
// services and the lane modes use the same codes
const SERVICES = [
  ['AIR_EXP', 'Air Export'],
  ['AIR_IMP', 'Air Import'],
  ['SEA_EXP_FCL', 'Sea Export FCL'],
  ['SEA_EXP_LCL', 'Sea Export LCL'],
  ['SEA_IMP_FCL', 'Sea Import FCL'],
  ['SEA_IMP_LCL', 'Sea Import LCL'],
  ['CUSTOMS_IMP', 'Customs clearance - Import'],
  ['CUSTOMS_EXP', 'Customs clearance - Export'],
  ['TRANSPORT', 'Transport / trucking'],
  ['WAREHOUSE', 'Warehousing'],
  ['COURIER', 'Courier / express'],
  ['PROJECT', 'Project / ODC cargo'],
  ['CROSS_TRADE', 'Cross trade'],
  ['INSURANCE', 'Cargo insurance'],
  ['DG', 'Dangerous goods handling'],
  ['COLD_CHAIN', 'Cold chain / temperature controlled'],
];
const VOLUME_UNITS = [
  ['KG', 'Kg'],
  ['CBM', 'CBM'],
  ['TEU', "TEU (20')"],
  ['FEU', "FEU (40')"],
  ['CONTAINERS', 'Containers'],
  ['SHIPMENTS', 'Shipments'],
  ['JOBS', 'Customs jobs'],
  ['TRUCKS', 'Trucks'],
  ['PALLETS', 'Pallets'],
  ['PKGS', 'Packages'],
];
const INCOTERMS = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];
const CONTAINER_TYPES = ['20GP', '40GP', '40HC', '45HC', '20RF', '40RF', '20OT', '40OT', '20FR', '40FR', '20TK', 'LCL'];
const SP_ROLES = [
  ['EXECUTIVE', 'Sales executive'],
  ['KAM', 'Key account manager'],
  ['MANAGER', 'Sales manager'],
  ['HEAD', 'Head of sales'],
  ['CS', 'Customer service (inside sales)'],
];
const TURNOVER = ['Up to 5 Cr', '5 - 25 Cr', '25 - 100 Cr', '100 - 500 Cr', '500 Cr +'];
const CREDIT_TERMS = [
  ['ADVANCE', 'Advance'],
  ['CASH', 'Cash / against delivery'],
  ['CREDIT', 'Credit (days)'],
  ['PDC', 'Post-dated cheque'],
];
// editable lists, seeded once
const LOOKUP_KINDS = {
  INDUSTRY: [
    'Pharmaceuticals',
    'Automobile & auto parts',
    'Garments & textiles',
    'Electronics & electricals',
    'Engineering goods & machinery',
    'Chemicals',
    'FMCG',
    'Food & agro / perishables',
    'Handicrafts & home decor',
    'Leather & footwear',
    'Gems & jewellery',
    'Medical devices',
    'Telecom',
    'IT hardware',
    'Steel & metals',
    'Plastics & packaging',
    'Furniture',
    'Toys & sports goods',
    'E-commerce',
    'Aerospace & defence',
    'Oil & gas',
    'Project cargo',
    'Others',
  ],
  SOURCE: [
    'Existing customer',
    'Reference',
    'Cold call',
    'Website / email enquiry',
    'Exhibition / trade fair',
    'Overseas agent nomination',
    'Tender / RFQ',
    'Social media',
    'Walk-in',
    'Associations (FIEO / EPC)',
    'Other',
  ],
  COMPETITOR: [],
  LOST_REASON: [
    'Rate higher',
    'Transit time',
    'Service issue',
    'Credit terms',
    'Nominated to another agent',
    'Shipment cancelled / no business',
    'No response from customer',
    'Relationship with competitor',
    'Other',
  ],
  DEPARTMENT: ['Logistics', 'Exports', 'Imports', 'Purchase', 'Accounts', 'Management', 'Supply chain', 'Commercial'],
  COMMODITY: [],
};

const MANAGER_ROLES = ['MANAGER', 'HEAD'];

// MS SQL: dates stay text (NVARCHAR(40)) as SQLite kept them; a text column in an index / UNIQUE needs a sized NVARCHAR.
// SQLite's UNIQUE let many rows have NULL (a prospect has no ledgerId, a person may have no code); MS SQL's UNIQUE allows
// only one NULL, so those two are unique indexes on the non-NULL values instead.
const CREATE_SALES_TABLES = [
  () =>
    createTableIfMissing(
      'SalesPersons',
      `id INT IDENTITY(1,1) PRIMARY KEY, code NVARCHAR(450), name NVARCHAR(MAX) NOT NULL, userId INT, username NVARCHAR(MAX),
    mobile NVARCHAR(MAX), phone NVARCHAR(MAX), email NVARCHAR(MAX), whatsapp NVARCHAR(MAX), designation NVARCHAR(MAX), role NVARCHAR(MAX), reportingToId INT,
    branchCodes NVARCHAR(MAX), services NVARCHAR(MAX), aliases NVARCHAR(MAX), joinDate NVARCHAR(40), leaveDate NVARCHAR(40), isActive INT DEFAULT 1,
    remarks NVARCHAR(MAX), createdBy NVARCHAR(MAX), updatedBy NVARCHAR(MAX), createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
    ),
  () => createIndexIfMissing('uq_salespersons_code', 'SalesPersons', 'code', { unique: true, where: 'code IS NOT NULL' }),
  () =>
    createTableIfMissing(
      'SalesCustomers',
      `id INT IDENTITY(1,1) PRIMARY KEY, ledgerId INT, partyId INT, name NVARCHAR(450) NOT NULL, status NVARCHAR(450),
    customerType NVARCHAR(MAX), industry NVARCHAR(MAX), segment NVARCHAR(MAX), source NVARCHAR(MAX), sourceDetail NVARCHAR(MAX), kamId INT, secondaryIds NVARCHAR(MAX),
    branchCode NVARCHAR(MAX), services NVARCHAR(MAX), address NVARCHAR(MAX), city NVARCHAR(MAX), state NVARCHAR(MAX), country NVARCHAR(MAX), pinCode NVARCHAR(MAX),
    gstin NVARCHAR(MAX), pan NVARCHAR(MAX), iec NVARCHAR(MAX), website NVARCHAR(MAX), phone NVARCHAR(MAX), email NVARCHAR(MAX),
    turnoverBand NVARCHAR(MAX), employees NVARCHAR(MAX), potentialAirKg FLOAT, potentialSeaFclTeu FLOAT, potentialSeaLclCbm FLOAT, potentialCustomsJobs FLOAT,
    potentialTrucks FLOAT, potentialRevenue FLOAT, currentSharePct FLOAT, competitors NVARCHAR(MAX), creditTerm NVARCHAR(MAX), creditDaysAsked INT, creditLimitAsked FLOAT,
    firstContactDate NVARCHAR(40), nextReviewDate NVARCHAR(40), lostReason NVARCHAR(MAX), lostTo NVARCHAR(MAX), lostDate NVARCHAR(40), remarks NVARCHAR(MAX),
    createdBy NVARCHAR(MAX), updatedBy NVARCHAR(MAX), createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
    ),
  () => createIndexIfMissing('uq_salescust_ledger', 'SalesCustomers', 'ledgerId', { unique: true, where: 'ledgerId IS NOT NULL' }),
  () => createIndexIfMissing('idx_salescust_kam', 'SalesCustomers', 'kamId, status'),
  () => createIndexIfMissing('idx_salescust_name', 'SalesCustomers', 'name'),
  () =>
    createTableIfMissing(
      'SalesContacts',
      `id INT IDENTITY(1,1) PRIMARY KEY, customerId INT NOT NULL, name NVARCHAR(MAX) NOT NULL, designation NVARCHAR(MAX), department NVARCHAR(MAX),
    mobile NVARCHAR(MAX), phone NVARCHAR(MAX), email NVARCHAR(MAX), whatsapp NVARCHAR(MAX), isPrimary INT DEFAULT 0, isDecisionMaker INT DEFAULT 0, sendQuotes INT DEFAULT 1,
    birthday NVARCHAR(40), anniversary NVARCHAR(40), linkedin NVARCHAR(MAX), remarks NVARCHAR(MAX), isActive INT DEFAULT 1, createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
    ),
  () => createIndexIfMissing('idx_salescontacts', 'SalesContacts', 'customerId'),
  () =>
    createTableIfMissing(
      'SalesLanes',
      `id INT IDENTITY(1,1) PRIMARY KEY, customerId INT NOT NULL, service NVARCHAR(MAX), origin NVARCHAR(MAX), originCountry NVARCHAR(MAX),
    destination NVARCHAR(MAX), destinationCountry NVARCHAR(MAX), commodity NVARCHAR(MAX), hsCode NVARCHAR(MAX), incoterm NVARCHAR(MAX), containerType NVARCHAR(MAX),
    shipmentsPerMonth FLOAT, volumePerShipment FLOAT, volumeUnit NVARCHAR(MAX), isDg INT DEFAULT 0, isTempControlled INT DEFAULT 0, currentVendor NVARCHAR(MAX),
    currentRate FLOAT, rateCurrency NVARCHAR(MAX), rateBasis NVARCHAR(MAX), targetRate FLOAT,
    status NVARCHAR(MAX), remarks NVARCHAR(MAX), isActive INT DEFAULT 1, createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
    ),
  () => createIndexIfMissing('idx_saleslanes', 'SalesLanes', 'customerId'),
  () =>
    createTableIfMissing(
      'SalesAssignments',
      `id INT IDENTITY(1,1) PRIMARY KEY, customerId INT NOT NULL, salesPersonId INT, role NVARCHAR(MAX), fromDate NVARCHAR(40), toDate NVARCHAR(40),
    reason NVARCHAR(MAX), changedBy NVARCHAR(MAX), createdAt NVARCHAR(40)`,
    ),
  () => createIndexIfMissing('idx_salesassign', 'SalesAssignments', 'customerId, fromDate'),
  // a customer billed on more than one ledger (iCAFFE keeps e.g. "X PVT LTD" and "X PVT LTD (IMPORT DUTY ACCOUNT)" / "-DUTY A/C" / "- DO"):
  // the main ledger is SalesCustomers.ledgerId, the others are here. kind REIMB = duty / DO / direct-party (reimbursement) account
  () =>
    createTableIfMissing(
      'SalesCustomerLedgers',
      `id INT IDENTITY(1,1) PRIMARY KEY, customerId INT NOT NULL, ledgerId INT NOT NULL UNIQUE, kind NVARCHAR(MAX),
    createdBy NVARCHAR(MAX), createdAt NVARCHAR(40)`,
    ),
  () => createIndexIfMissing('idx_salescustledgers', 'SalesCustomerLedgers', 'customerId'),
  // kind + value together must stay under MS SQL's 1700-byte index key limit
  () =>
    createTableIfMissing(
      'SalesLookups',
      `id INT IDENTITY(1,1) PRIMARY KEY, kind NVARCHAR(100) NOT NULL, value NVARCHAR(450) NOT NULL, sortOrder INT, isActive INT DEFAULT 1,
    createdAt NVARCHAR(40), updatedAt NVARCHAR(40), UNIQUE (kind, value)`,
    ),
];

async function seedLookups() {
  const seededKinds = new Set(
    (await q('SELECT kind, count(*) n FROM SalesLookups GROUP BY kind')).map((row) => row.kind),
  );
  for (const [kind, values] of Object.entries(LOOKUP_KINDS)) {
    if (seededKinds.has(kind)) continue;
    let sortOrder = 0;
    for (const value of values) {
      // insert unless that kind + value is already there (was INSERT OR IGNORE on SQLite)
      await x(
        `INSERT INTO SalesLookups (kind, value, sortOrder, isActive, createdAt, updatedAt) SELECT ?, ?, ?, 1, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM SalesLookups WHERE kind = ? AND value = ?)`,
        [kind, value, ++sortOrder, now(), now(), kind, value],
      );
    }
  }
}

let ready = null;
const ensure = () => {
  ready =
    ready ||
    (async () => {
      try {
        for (const createStep of CREATE_SALES_TABLES) await createStep();
        await seedLookups();
      } catch (error) {
        ready = null;
        throw error;
      }
    })();
  return ready;
};

// ---- who sees what ----
const isManagerRole = (person) => MANAGER_ROLES.includes(String(person.role || '').toUpperCase());

// the person and everyone reporting to them (any depth)
async function teamOf(person) {
  const team = new Set([person.id]);
  if (!isManagerRole(person)) return team;
  const everyone = await q('SELECT id, reportingToId FROM SalesPersons');
  let grew = true;
  while (grew) {
    grew = false;
    for (const other of everyone) {
      if (other.reportingToId && team.has(other.reportingToId) && !team.has(other.id)) {
        team.add(other.id);
        grew = true;
      }
    }
  }
  return team;
}

// the branches picked in the top bar (x-branch), limited to those the user may see; null = every branch
async function viewerBranches(req, user) {
  try {
    const allowed = await allowedFor(user);
    const wanted = String((req.get && req.get('x-branch')) || '')
      .trim()
      .toUpperCase();
    if (wanted && wanted !== 'ALL' && (!allowed || allowed.includes(wanted))) return [wanted];
    if (allowed) return allowed;
    return null;
  } catch {
    return null;
  }
}

// admin: everything (in the branches picked). A user linked to a sales person: own customers (KAM or secondary) and, for a
// manager / head, everyone reporting to them (any depth). Any other user: the customers of the branches they may see.
async function viewer(req) {
  await ensure();
  const user = req.user || {};
  const isAdmin = String(user.role || '').toLowerCase() === 'admin';
  const [me] = user.id
    ? await q('SELECT TOP 1 * FROM SalesPersons WHERE userId = ? AND coalesce(isActive, 1) = 1 ORDER BY id', [
        user.id,
      ])
    : [null];
  const team = me && !isAdmin ? await teamOf(me) : null; // null = not limited by person
  const branches = await viewerBranches(req, user);
  const canManage = isAdmin || !me || isManagerRole(me);
  return { isAdmin, me, team, branches, canManage, user: user.fullName || user.username || user.email || '' };
}

// SQL condition on SalesCustomers (alias c) for the viewer
function customerWhere(v, alias = 'c') {
  const w = [];
  const p = [];
  if (v.team) {
    const ids = [...v.team];
    const secondary = ids.map(() => `CONCAT(',', coalesce(${alias}.secondaryIds, ''), ',') LIKE ?`).join(' OR ');
    w.push(`(${alias}.kamId IN (${ids.map(() => '?').join(',')}) OR ${secondary})`);
    p.push(...ids, ...ids.map((id) => `%,${id},%`));
  } else if (v.branches && v.branches.length) {
    w.push(
      `(${alias}.branchCode IS NULL OR ${alias}.branchCode = '' OR upper(${alias}.branchCode) IN (${v.branches.map(() => '?').join(',')}))`,
    );
    p.push(...v.branches);
  }
  return { w, p };
}

// ---- helpers ----
const clean = (s) => (s == null ? null : String(s).trim() || null);
const upper = (s) => (clean(s) ? clean(s).toUpperCase() : null);
const numOrNull = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};
const listOf = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((s) => String(s).trim()).filter(Boolean);
const csv = (v) => {
  const list = listOf(v);
  return list.length ? list.join(',') : null;
};
const nameKey = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/\b(MR|MRS|MS|DR)\.?\s+/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
const GSTIN_RE = /^(?!0{15})[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/; // iCAFFE keeps 000000000000000 for 'no GSTIN'
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// sales person matched to a name typed in iCAFFE (docket "marketing person", party marketing person): name or alias
async function personByName(name) {
  const wantedKey = nameKey(name);
  if (!wantedKey) return null;
  const people = await q('SELECT id, name, aliases FROM SalesPersons');
  return (
    people.find(
      (person) =>
        nameKey(person.name) === wantedKey || listOf(person.aliases).some((alias) => nameKey(alias) === wantedKey),
    ) || null
  );
}

// the Sundry Debtors groups (and every group under them)
async function debtorGroupIds() {
  const groups = await q('SELECT id, parentId, name FROM AccountGroups');
  const roots = groups
    .filter((group) => /^sundry debtors$/i.test(String(group.name || '').trim()))
    .map((group) => group.id);
  const ids = new Set(roots);
  let grew = true;
  while (grew) {
    grew = false;
    for (const group of groups) {
      if (group.parentId && ids.has(group.parentId) && !ids.has(group.id)) {
        ids.add(group.id);
        grew = true;
      }
    }
  }
  return ids;
}

// ---- iCAFFE debtor groups ----
// iCAFFE keeps debtors in groups named after the sales person ("SUNDRY DEBTORS (DEEPAK KUMAR)", "Sundry Debtors - Mr. Rajan
// Sharma", "SUNDRY DEBTORS (POOJA SINGH-MUMBAI)"), after a branch / place, or after a kind (DIRECT, COURIER DIVISION, OVERSEAS
// AGENT, CASE, DISPUTED, CUSTOM DUTY, Blocked Recoveries). groupInfo() reads the person, the kind and the status out of the name.
const NOT_PERSON = [
  'DIRECT',
  'COURIER DIVISION',
  'OVERSEAS AGENT',
  'CASE',
  'DISBUTED',
  'DISPUTED',
  'W/KYC',
  'W KYC',
  'CUSTOM DUTY',
  'HYDERABAD',
  'BANGALORE',
  'MAROL BRANCH',
  'GOA',
  'PUNE',
  'AHAMEDABAD',
  'AHMEDABAD',
  'GUJRAT',
  'LUDHIANA',
  'ANDHERI',
  'CHENNAI',
  'MUMBAI',
  'JAIPUR',
  'DELHI',
  'KOLKATA',
  'KOLKATTA',
  'BLOCKED RECOVERIES',
  'OVERSEAS',
];
const PLACE_WORDS = /\b(MUMBAI|DELHI|JAIPUR|CHENNAI|KOLKAT+A|YUSUF SARAI|EXPORT|IMPORT|BRANCH|AHMD|AHMEDABAD)\b/g;
const FINANCIAL_YEAR_IN_NAME = /\(\s*\d{4}\s*-\s*\d{4}\s*\)/;

// the text that may name the person: "(...)", "Sundry Debtors - ...", or "Sundry Debtors (..." without the closing bracket
function personPartOf(groupName) {
  const inner =
    (/\(([^)]*)\)/.exec(groupName) || [])[1] ||
    (/sundry debtors\s*-\s*(.+)$/i.exec(groupName) || [])[1] ||
    (/^sundry debtors\s*\(?\s*([^)]*)$/i.exec(groupName) || [])[1] ||
    '';
  return inner.replace(/^\s*(MR|MRS|MS|DR)\.?\s+/i, '').trim();
}

const titleCase = (text) => text.replace(/\b([A-Z])([A-Z]*)\b/g, (match, first, rest) => first + rest.toLowerCase());

function groupInfo(name) {
  const groupName = String(name || '').trim();
  const upperName = groupName.toUpperCase();
  const info = { person: null, kind: null, status: null, customerType: null, service: null };
  if (/CUSTOM\s*DUTY/.test(upperName)) info.kind = 'REIMB';
  if (/\(\s*CASE\s*\)|BLOCKED RECOVER/.test(upperName)) info.status = 'BLOCKED';
  else if (/DIS[BP]UTED|W\/?\s*KYC/.test(upperName)) info.status = 'ON_HOLD';
  if (/OVERSEAS/.test(upperName)) info.customerType = 'OVERSEAS_AGENT';
  if (/COURIER/.test(upperName)) info.service = 'COURIER';
  if (FINANCIAL_YEAR_IN_NAME.test(upperName)) return info;
  const inner = personPartOf(groupName);
  if (!inner) return info;
  if (NOT_PERSON.includes(inner.toUpperCase()) || /^COMMITTED\b/i.test(inner)) return info;
  const person = inner
    .split(/\s*-\s*/)[0]
    .toUpperCase()
    .replace(PLACE_WORDS, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (person && /^[A-Z. ]{3,}$/.test(person) && !NOT_PERSON.includes(person)) info.person = titleCase(person);
  return info;
}

// a ledger that is the duty / DO / direct-party (reimbursement) account of a customer
const isReimbLedger = (name, groupName) =>
  /CUSTOM\s*DUTY/i.test(groupName || '') ||
  /DUTY\s*(A\/?C|ACCOUNT)|IMPORT DUTY|\(\s*DIRECT PARTY|[-(]\s*D\.?O\.?\s*\)?$|\bDUTY\b/i.test(name || '');

// the customer's own name without the account suffixes, for matching its ledgers
const DROP = new Set([
  'PVT',
  'PRIVATE',
  'PRIVAT',
  'LTD',
  'LIMITED',
  'LIMITE',
  'LIMIT',
  'LTD.',
  'LLP',
  'INC',
  'CO',
  'COMPANY',
  'THE',
  'INDIA',
  'I',
  'P',
  'M/S',
  'MS',
  'AND',
]);
const baseName = (name) =>
  String(name || '')
    .toUpperCase()
    .replace(/\((IMPORT )?DUTY ACCOUNT\)|\(DIRECT PARTY ACCOUNT\)|\(OVERSEAS\)|\(CASE\)|\(FY[^)]*\)/g, ' ')
    .replace(/[-\s]+(DUTY A\/?C|DUTY|DO|DR|COURIER DIV(ISION)?)\s*$/g, ' ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((word) => word && !DROP.has(word))
    .join(' ');

const panOf = (gstin, pan) => {
  const gstinText = String(gstin || '').toUpperCase();
  if (GSTIN_RE.test(gstinText) && PAN_RE.test(gstinText.slice(2, 12))) return gstinText.slice(2, 12);
  const panText = String(pan || '').toUpperCase();
  return PAN_RE.test(panText) ? panText : null;
};

export {
  groupInfo,
  isReimbLedger,
  baseName,
  panOf,
  q,
  x,
  now,
  today,
  ensure,
  viewer,
  customerWhere,
  personByName,
  debtorGroupIds,
  nameKey,
  clean,
  upper,
  numOrNull,
  listOf,
  csv,
  GSTIN_RE,
  PAN_RE,
  EMAIL_RE,
  CUSTOMER_STATUS,
  CUSTOMER_TYPES,
  SEGMENTS,
  SERVICES,
  VOLUME_UNITS,
  INCOTERMS,
  CONTAINER_TYPES,
  SP_ROLES,
  TURNOVER,
  CREDIT_TERMS,
  LOOKUP_KINDS,
};
