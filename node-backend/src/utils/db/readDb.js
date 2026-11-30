// The heavy account reads (Accounts dashboard, account reports: lakhs of voucher lines).
// On SQLite these ran on a second, read-only connection so they did not hold up every other user. MS SQL runs
// queries of many users side by side on its own (the Sequelize pool keeps several connections), so they simply use
// the main connection; the branch scope of the top bar is applied there by branchScope.middleware.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

/** Same call shape as the routes' q(sql, replacements): returns the rows. */
async function q(sql, replacements = []) {
  return sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
}

export { q };
