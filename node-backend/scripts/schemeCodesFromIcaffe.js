// Puts iCAFFE's export scheme codes into the Scheme Code master. Only the codes the master does not have are added;
// codes already there are never changed (a different description is only reported).
//   node scripts/schemeCodesFromIcaffe.js           shows what would be added (changes nothing)
//   node scripts/schemeCodesFromIcaffe.js --apply   adds the missing codes
// It works on the database of node-backend/.env - take a backup first (npm run backup-db).
import { QueryTypes } from 'sequelize';
import { sequelize } from '../src/config/database.js';

// iCAFFE's Scheme Code list (Shipping Bill > Item > Scheme Code search), as it was on 22-Dec-2026
const ICAFFE_SCHEMES = [
  ['00', 'FREE SHIPPING BILL INVOLING REMITTANCE OF FOREIGN EXCHANGE'], ['01', 'ADVANCE LICENCE WITH ACTUAL USER CONDITION'],
  ['02', 'ADVANCE LICENCE FOR INTERMEDIATE SUPPLIES'], ['03', 'ADVANCE LICENCE'], ['04', 'ADVANCE RELEASE ORDER'],
  ['05', 'ADVANCE LICENCE FOR DEEMED EXPORTS'], ['06', 'DEPB POST EXPORT'], ['07', 'DEPB-PRE EXPORTS'], ['08', 'REPLENISHMENT LICENCE'],
  ['09', 'DIAMOND IMPREST LICENCE'], ['10', 'BULK LICENCE'], ['11', 'CONCESSIONAL DUTY EPCG SCHEME'], ['12', 'ZERO DUTY EPCG SCHEME'], ['13', 'CCP'],
  ['14', 'IMPORT LICENCE FOR RESTRICTED ITEMS OF IMPORTS'], ['15', 'SPECIAL IMPORT LICENCE'], ['16', 'EXPORT LICENCE'],
  ['17', 'ADVANCE LICENCE FOR ANUAL REQUIREMENT'], ['18', 'DUTY FREE REPLENISHMENT CERTIFICATE'], ['19', 'DRAWBACK'], ['20', 'JOBBING(JBG)'],
  ['21', 'EOU/EPZ/SEZ/EHTP/STP'], ['22', 'SERVED FROM INDIA SCHEMES (DFCC)'], ['23', 'TARGET PLUS SCHEME'], ['24', 'VISHESH KRISHI UPAJ YOJANA'],
  ['25', 'DFCE FOR STATUS HOLDER'], ['26', 'DUTY FREE IMPORT AUTHORIZATION'], ['27', 'FOCUS MARKET SCHEME'], ['28', 'FOCUS PRODUCT SCHEME LICENSE'],
  ['29', 'HIGH TECH PRODUCTS EXPORT PROMOTION SCHEME'], ['30', 'EPCG DUTY BASED'], ['31', 'STATUS HOLDER INCENTIVE SCRIP(SHIS)'], ['32', 'TARIFF QUOTA'],
  ['34', 'POST EXPORT EPCG DUTY CREDIT SCRIPT'], ['35', 'INCREMENTAL INCENTIVISATION SCHEME'], ['36', 'MERCHANDISE EXPORTS FROM INDIA SCHEME(MEIS)'],
  ['37', 'SERVICE EXPORT INCENTIVE SCHEME'], ['39', 'REBATE OF STATE AND CENTRAL TAXES LEVIES'],
  ['40', 'DBK AND ADVANCE LICENCE FOR ANNUAL REQUIREMENT'], ['41', 'DRAWBACK AND ADVANCE LICENCE'], ['42', 'DRAWBACK AND DFIA'],
  ['43', 'DRAWBACK AND ZERO DUTY EPCG'], ['44', 'DRAWBACK AND CONCESSIONAL DUTY EPCG'], ['45', 'DRAWBACK AND PRE EXPORT DEPB'],
  ['46', 'DRAWBACK AND POST EXPORT DEPB'], ['47', 'DRAWBACK AND JBG'], ['48', 'DRAWBACK AND DIAMOND IMPREST LICENCE'], ['49', 'DRAWBACK AND EOU/EPZ/SEZ'],
  ['50', 'EPCG AND ADVANCE LICENCE'], ['51', 'EPCG AND DFIA'], ['52', 'EPCG AND JBG'], ['53', 'EPCG AND DIAMOND IMPREST LICENCE'],
  ['54', 'EPCG AND REPLENISHMENT LICENCE'], ['55', 'EPCG AND DEPB(POST EXPORTS)'], ['56', 'EPCG AND ADVANCE LICENCE FOR ANNUAL REQ'], ['59', 'DFIA AND EPCG'],
  ['60', 'DRAWBACK AND ROSCTL'], ['61', 'EPCG, DRAWBACK AND ROSCTL'], ['62', 'DRAWBACK AND SPECIAL DEEC(4.04A)'], ['63', 'EPCG,DRAWBACK AND SPECIAL DEEC(4.04A)'],
  ['64', 'DRAWBACK, SPECIAL ADVANCE AUTHORISATION AND ROSCTL'], ['65', 'EPCG, DRAWBACK, SPECIAL ADVANCE AUTHORISATION AND ROSCTL'],
  ['71', 'EPCG,DRAWBACK AND DEEC'], ['72', 'EPCG,DRAWBACK AND DFIA'], ['73', 'EPCG,DRAWBACK AND JOBBING'], ['74', 'EPCG DRAWBACK AND DIAMOND IMPREST LICENCE'],
  ['75', 'EPCG DRAWBACK AND DEPB POST EXPORT'], ['76', 'EPCG DRAWBACK AND DEPB(PRE-EXPORT)'], ['79', 'EPCG,DRAWBACK AND DFIA'],
  ['80', 'EPCG,DRAWBACK AND ADVANCE LICENCE FOR ANNUAL REQUIREMENT'], ['81', 'DFIA AND DRAWBACK'],
  ['91', 'MERCHANDISE EXPORT INCENTIVE SCHEME FOR ECOMMERCE SHIPMENTS'], ['98', 'FREE SHIPPING BILL INVOLVING INDIAN CURRENCY'], ['99', 'NFEI'],
];

// the same groups the Scheme tab works with (frontend Schemes/schemeUtils.js)
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, step) => String(from + step).padStart(2, '0'));
const DBK = new Set(['19', ...range(40, 49), ...range(60, 65), ...range(71, 76), ...range(79, 81)]);
const NO_LICENCE = new Set(['00', '13', '19', '20', '21', '22', '23', '24', '25', '27', '28', '29', '31', '32', '34', '35', '36', '37', '39', '47', '49', '60', '91', '98', '99']);
// RoDTEP is not given with RoSCTL, nor on a free (Indian rupee) or NFEI shipping bill
const NO_RODTEP = new Set(['60', '61', '64', '65', '98', '99']);

const apply = process.argv.includes('--apply');

async function main() {
  const table = sequelize.getQueryInterface().quoteIdentifier('SchemeCodes');
  const rows = await sequelize.query(`SELECT code, ${sequelize.getQueryInterface().quoteIdentifier('desc')} AS description FROM ${table}`, { type: QueryTypes.SELECT });
  const have = new Map(rows.map((row) => [String(row.code).trim(), String(row.description || '').trim()]));
  const missing = ICAFFE_SCHEMES.filter(([code]) => !have.has(code));
  const differ = ICAFFE_SCHEMES.filter(([code, description]) => have.has(code) && have.get(code).toUpperCase() !== description.toUpperCase());

  console.log(`Scheme Code master: ${rows.length} code(s); iCAFFE: ${ICAFFE_SCHEMES.length}; missing here: ${missing.length}`);
  if (missing.length) console.table(missing.map(([code, description]) => ({ code, description })));
  if (differ.length) {
    console.log('\nThese codes are there with another description (left as they are):');
    console.table(differ.map(([code, description]) => ({ code, here: have.get(code), iCAFFE: description })));
  }
  if (!missing.length) return;
  if (!apply) {
    console.log('\nNothing was changed. Run again with --apply to add the missing codes.');
    return;
  }
  const now = new Date();
  await sequelize.getQueryInterface().bulkInsert('SchemeCodes', missing.map(([code, description]) => ({
    code, desc: description, requiresDbk: DBK.has(code), requiresLicense: !NO_LICENCE.has(code), requiresRodtep: !NO_RODTEP.has(code), isActive: true,
    createdAt: now, updatedAt: now,
  })));
  console.log(`\nAdded ${missing.length} scheme code(s).`);
}

main()
  .catch((error) => {
    console.error('Stopped:', error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
