import { sequelize, DataTypes } from '../config/database.js';

// An import item of a licence, under one of its export items (iCAFFE: Exp Sr No (E), Imp Sr No (C), Import Item Desc,
// Import Item Type IMP / IND, Quantity, UQC, Balance Qty, Total CIF and its currency)
const LicenseImportItem = sequelize.define('LicenseImportItem', {
  licenseId: { type: DataTypes.INTEGER, allowNull: false },
  slnoE: { type: DataTypes.INTEGER, allowNull: false },
  slnoC: { type: DataTypes.INTEGER, allowNull: false },
  itemDesc: { type: DataTypes.STRING(500), allowNull: true },
  itemType: { type: DataTypes.STRING(3), allowNull: true, defaultValue: 'IMP' },
  qty: { type: DataTypes.DECIMAL(18, 5), allowNull: true },
  unit: { type: DataTypes.STRING(10), allowNull: true },
  balanceQty: { type: DataTypes.DECIMAL(18, 5), allowNull: true },
  totalCif: { type: DataTypes.DECIMAL(18, 2), allowNull: true },
  cifCurrency: { type: DataTypes.STRING(3), allowNull: true },
});

export default LicenseImportItem;
