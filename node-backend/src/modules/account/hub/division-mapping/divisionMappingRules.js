// Division Mapping (as on iCAFFE): every branch has its four divisions, and each of them is mapped to one ledger
// account and an e-mail id. No database here, so the checks can be run on their own.

// in the order the list shows them under a branch
export const DIVISIONS = [
  ['AE', 'Export Air'],
  ['SE', 'Export Sea'],
  ['AI', 'Import Air'],
  ['SI', 'Import Sea'],
];
export const MAX_EMAIL_LENGTH = 50;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DIVISION_CODES = DIVISIONS.map(([code]) => code);

/** The first thing wrong with a mapping request; nothing when it can be saved. */
export function divisionMappingProblem(body) {
  if (!Number(body.ledgerId)) return 'Enter Account Name';
  const email = String(body.email || '').trim();
  if (email && (email.length > MAX_EMAIL_LENGTH || !EMAIL.test(email))) return 'Email ID is not valid';
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) return 'Select at least one Branch / Division';
  for (const row of rows) {
    if (!String((row && row.branchCode) || '').trim() || !DIVISION_CODES.includes(row.division))
      return 'A selected Branch / Division is not valid';
  }
  return null;
}

/** Every branch with its four divisions, each with the account it is mapped to (if any). */
export function mappingRowsOf(branches, mappings) {
  const byKey = new Map(mappings.map((mapping) => [`${mapping.branchCode}|${mapping.division}`, mapping]));
  return branches.flatMap((branch) =>
    DIVISIONS.map(([division, divisionName]) => {
      const mapping = byKey.get(`${branch.code}|${division}`) || {};
      return {
        branchCode: branch.code,
        branchName: branch.name || branch.code,
        division,
        divisionName,
        ledgerId: mapping.ledgerId || null,
        accountName: mapping.accountName || '',
        email: mapping.email || '',
        modifiedBy: mapping.modifiedBy || '',
        updatedAt: mapping.updatedAt || '',
      };
    }),
  );
}
