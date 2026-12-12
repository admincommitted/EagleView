// Seals the passwords / API keys that are still in plain text in the database (see src/utils/security/secretBox.js).
// Needs SECRETS_KEY in node-backend\.env. Take a database backup first (BACKUP_EDI_DB.bat).
//
//   node scripts/sealSecrets.js            -> only shows how many values are plain / sealed, changes nothing
//   node scripts/sealSecrets.js --apply    -> seals the plain ones
//   node scripts/sealSecrets.js --open     -> the way back: stores every sealed value in plain text again
//                                             (run it BEFORE removing or changing SECRETS_KEY)
import { sequelize } from '../src/config/database.js';
import * as models from '../src/models/index.js';
import { SECRET_FIELDS, isSealed, open, seal, sealingOn } from '../src/utils/security/secretBox.js';

const apply = process.argv.includes('--apply');
const unseal = process.argv.includes('--open');

async function run() {
  if (!sealingOn()) {
    console.log('SECRETS_KEY is not set in .env (or is shorter than 32 characters) - nothing to do.');
    return;
  }
  let plain = 0;
  let sealed = 0;
  let changed = 0;
  let unreadable = 0;
  for (const [modelName, fields] of SECRET_FIELDS) {
    const Model = models[modelName];
    if (!Model) continue;
    for (const row of await Model.findAll()) {
      const changes = {};
      for (const field of fields) {
        const stored = row.getDataValue(field);
        if (stored === null || stored === undefined || stored === '') continue;
        if (isSealed(stored)) {
          sealed += 1;
          const readable = open(stored);
          if (readable === '') unreadable += 1;
          else if (unseal) changes[field] = readable;
        } else {
          plain += 1;
          if (apply) changes[field] = seal(stored, Model.rawAttributes[field].type._length || 0);
        }
      }
      const fieldNames = Object.keys(changes);
      if (fieldNames.length === 0) continue;
      // written as they are (raw), past the model's own sealing; updatedAt is left alone
      for (const field of fieldNames) row.setDataValue(field, changes[field]);
      await row.save({ fields: fieldNames, silent: true, hooks: false, validate: false });
      changed += fieldNames.length;
      console.log(`${modelName} #${row.id}: ${fieldNames.join(', ')} ${unseal ? 'opened' : 'sealed'}`);
    }
  }
  console.log(`\nPlain text: ${plain}   Sealed: ${sealed}   Changed now: ${changed}`);
  if (unreadable) console.log(`${unreadable} sealed value(s) cannot be opened with this SECRETS_KEY - type them again in Settings.`);
  if (!apply && !unseal && plain) console.log('Run again with --apply to seal the plain ones.');
}

run()
  .catch((error) => {
    console.error('FAILED:', error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
