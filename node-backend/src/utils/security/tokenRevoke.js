// Logged-out login tokens. Logout sends the token here; its id (jti) is refused until it would have expired, so a copied
// token stops working at logout instead of at expiry. Kept in table RevokedTokens (survives a restart) and in memory for
// the check on every call.
import { sequelize } from '../../config/database.js';
import { createTableIfMissing } from '../db/sqlServer.js';

const ONE_DAY_SECONDS = 86400; // a token without exp is kept as long as a login token lives

const revoked = new Map(); // jti -> exp (seconds)
let ready = null;
let listRead = false; // true once the logged-out list was read from the table

const nowInSeconds = () => Math.floor(Date.now() / 1000);

async function loadRevokedTokens() {
  // jti is the PRIMARY KEY, so it needs a sized NVARCHAR (MAX cannot be a key); exp is seconds, fits INT
  await createTableIfMissing('RevokedTokens', 'jti NVARCHAR(450) PRIMARY KEY, exp INT NOT NULL, userId INT, at NVARCHAR(40)');
  await sequelize.query('DELETE FROM RevokedTokens WHERE exp < ?', { replacements: [nowInSeconds()] });
  const [rows] = await sequelize.query('SELECT jti, exp FROM RevokedTokens');
  rows.forEach((row) => revoked.set(row.jti, row.exp));
}

function load() {
  ready =
    ready ||
    (async () => {
      try {
        await loadRevokedTokens();
        listRead = true;
      } catch (error) {
        ready = null;
        console.warn('[Auth] revoked tokens not loaded:', error.message);
      }
    })();
  return ready;
}

// read at start-up, so the first request already knows the logged-out tokens
load();

async function revoke(payload) {
  if (!payload || !payload.jti) return false;
  const exp = Number(payload.exp) || nowInSeconds() + ONE_DAY_SECONDS;
  revoked.set(payload.jti, exp);
  await load();
  const jti = String(payload.jti);
  const userId = payload.id || null;
  const at = new Date().toISOString();
  // update the row when the token is already there, else insert it (was INSERT OR REPLACE on SQLite)
  await sequelize.query(
    'UPDATE RevokedTokens SET exp = ?, userId = ?, at = ? WHERE jti = ?; IF @@ROWCOUNT = 0 INSERT INTO RevokedTokens (jti, exp, userId, at) VALUES (?,?,?,?)',
    { replacements: [exp, userId, at, jti, jti, exp, userId, at] },
  );
  return true;
}

function isRevoked(payload) {
  if (!payload || !payload.jti) return false;
  const exp = revoked.get(payload.jti);
  if (exp == null) return false;
  if (exp < Date.now() / 1000) {
    revoked.delete(payload.jti);
    return false;
  }
  return true;
}

/** False until the logged-out list was read: until then nobody can tell whether a token was logged out. */
const isLoaded = () => listRead;

export { revoke, isRevoked, load, isLoaded };
