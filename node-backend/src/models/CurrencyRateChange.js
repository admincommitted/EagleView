import { sequelize, DataTypes } from '../config/database.js';

// Every change of a rate in the Currency master: who, when, and the values before and after. CurrencyRateHistory keeps
// what CBIC notified; this keeps what was done to the master - typed by hand, synced, added or deleted.
// Rows are only added, never changed or deleted.
const CurrencyRateChange = sequelize.define(
  'CurrencyRateChange',
  {
    currencyCode: { type: DataTypes.STRING(10), allowNull: false },
    action: { type: DataTypes.STRING(20), allowNull: false }, // EDIT, ADD, DELETE, CBIC, MARKET
    oldImportRate: { type: DataTypes.DECIMAL(18, 6), allowNull: true },
    newImportRate: { type: DataTypes.DECIMAL(18, 6), allowNull: true },
    oldExportRate: { type: DataTypes.DECIMAL(18, 6), allowNull: true },
    newExportRate: { type: DataTypes.DECIMAL(18, 6), allowNull: true },
    oldEffectiveDate: { type: DataTypes.STRING(10), allowNull: true }, // 'YYYY-MM-DD', the day in India
    newEffectiveDate: { type: DataTypes.STRING(10), allowNull: true },
    oldNotificationNo: { type: DataTypes.STRING, allowNull: true },
    newNotificationNo: { type: DataTypes.STRING, allowNull: true },
    note: { type: DataTypes.STRING, allowNull: true }, // a change of the code, the name or "Standard"
    changedBy: { type: DataTypes.STRING, allowNull: true },
  },
  { timestamps: true, updatedAt: false, indexes: [{ fields: ['currencyCode', 'createdAt'] }] },
);

export default CurrencyRateChange;
