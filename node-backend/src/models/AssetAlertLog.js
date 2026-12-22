import { sequelize, DataTypes } from '../config/database.js';

// One line per expiry already mailed (key like "asset:12:insuranceTill:2027-01-05"), so the morning alert mail tells
// each expiry once; a new date makes a new key and it comes again. The Validity Alerts ("validity:...") and the bell
// alerts of new customs notifications ("news:...") keep their keys here too (utils/common/alertAudience.js).
const AssetAlertLog = sequelize.define(
  'AssetAlertLog',
  {
    alertKey: { type: DataTypes.STRING(160), allowNull: false, unique: true },
    sentOn: { type: DataTypes.DATEONLY, allowNull: false },
  },
  {},
);

export default AssetAlertLog;
