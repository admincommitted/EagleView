import { sequelize, DataTypes } from '../config/database.js';
import { secretField } from '../utils/security/secretBox.js';

const STRING_LENGTH = 255;

const IcegateProfile = sequelize.define('IcegateProfile', {
  profileName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  loginId: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  // password, apiKey and imapAppPassword are sealed in the table when SECRETS_KEY is set (utils/security/secretBox.js)
  password: secretField('password', { type: DataTypes.STRING, allowNull: false }, STRING_LENGTH),
  apiKey: secretField('apiKey', { type: DataTypes.TEXT, allowNull: false }),
  baseUrl: {
    type: DataTypes.STRING,
    defaultValue: 'https://cisapi.icegate.gov.in',
  },
  linkedChaCode: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Optional CHA Code to auto-select this profile',
  },
  isDefault: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  imapEmail: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Email address to listen for ICEGATE PDFs',
  },
  imapAppPassword: secretField(
    'imapAppPassword',
    { type: DataTypes.STRING, allowNull: true, comment: 'App password for IMAP access' },
    STRING_LENGTH,
  ),
  imapHost: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'imap.gmail.com',
  },
  imapFolder: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'INBOX',
    comment: 'IMAP Folder/Label to scan',
  },
  imapPort: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 993,
  },
});

export default IcegateProfile;
