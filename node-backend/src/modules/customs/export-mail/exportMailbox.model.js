// The office mailboxes the clients' invoices arrive in (Settings > Email > Mailboxes for export documents). They are
// kept apart from the ICEGATE profiles, whose mailbox is the one ICEGATE's own mails go to.
import { sequelize, DataTypes } from '../../../config/database.js';
import { secretField } from '../../../utils/security/secretBox.js';

const ExportMailbox = sequelize.define('ExportMailbox', {
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  // sealed in the table when SECRETS_KEY is set (utils/security/secretBox.js)
  appPassword: secretField('appPassword', { type: DataTypes.TEXT, allowNull: false }),
  host: { type: DataTypes.STRING, allowNull: false, defaultValue: 'imap.gmail.com' },
  port: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 993 },
});

// which user may read which mailbox: mailboxKey is "m<id>" (a mailbox above) or "p<id>" (the mailbox of an ICEGATE
// profile). An admin reads every mailbox and needs no row here.
const ExportMailboxAccess = sequelize.define(
  'ExportMailboxAccess',
  {
    userId: { type: DataTypes.INTEGER, allowNull: false },
    mailboxKey: { type: DataTypes.STRING(20), allowNull: false },
  },
  { indexes: [{ unique: true, fields: ['userId', 'mailboxKey'] }] },
);

let tableReady = null;
let accessReady = null;

/** The model once its table is there (made on first use; nothing else in the database is touched). */
export function exportMailboxes() {
  if (!tableReady) {
    tableReady = ExportMailbox.sync().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  return tableReady.then(() => ExportMailbox);
}

/** The access model once its table is there (made on first use). */
export function exportMailboxAccess() {
  if (!accessReady) {
    accessReady = ExportMailboxAccess.sync().catch((error) => {
      accessReady = null;
      throw error;
    });
  }
  return accessReady.then(() => ExportMailboxAccess);
}
