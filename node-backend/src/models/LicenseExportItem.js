import { sequelize, DataTypes } from '../config/database.js';

// An export item of a licence in the Licence master (iCAFFE: Exp Sr No (E), Item Desc, Quantity, UQC)
const LicenseExportItem = sequelize.define('LicenseExportItem', {
  licenseId: { type: DataTypes.INTEGER, allowNull: false },
  slnoE: { type: DataTypes.INTEGER, allowNull: false },
  itemDesc: { type: DataTypes.STRING(500), allowNull: true },
  qty: { type: DataTypes.DECIMAL(18, 5), allowNull: true },
  unit: { type: DataTypes.STRING(10), allowNull: true },
});

export default LicenseExportItem;
