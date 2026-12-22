import { sequelize, DataTypes } from '../config/database.js';

// An asset sent out for repair: to which vendor, for what, when it went and when it came back at what cost.
// An OPEN row means the asset is still with the vendor.
const AssetRepair = sequelize.define(
  'AssetRepair',
  {
    assetId: { type: DataTypes.INTEGER, allowNull: false },
    vendorName: { type: DataTypes.STRING(150), allowNull: true },
    problem: { type: DataTypes.TEXT, allowNull: true },
    sentDate: { type: DataTypes.DATEONLY, allowNull: false },
    expectedDate: { type: DataTypes.DATEONLY, allowNull: true },
    returnDate: { type: DataTypes.DATEONLY, allowNull: true },
    cost: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'OPEN' }, // OPEN | CLOSED
    remarks: { type: DataTypes.TEXT, allowNull: true },
    sentBy: { type: DataTypes.STRING(150), allowNull: true },
    closedBy: { type: DataTypes.STRING(150), allowNull: true },
  },
  { indexes: [{ fields: ['assetId'] }, { fields: ['status'] }] },
);

export default AssetRepair;
