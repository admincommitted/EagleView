import { sequelize, DataTypes } from '../config/database.js';

// An AMC, extended warranty, insurance, rent / lease agreement or any other paper with an end date that covers one or
// more assets (one printer AMC can cover five printers). The assets it covers are in AssetContractLinks.
const AssetContract = sequelize.define(
  'AssetContract',
  {
    contractType: { type: DataTypes.STRING(30), allowNull: false }, // AMC | WARRANTY | INSURANCE | RENT | LEASE | OTHER
    vendorName: { type: DataTypes.STRING(150), allowNull: true },
    contractNo: { type: DataTypes.STRING(80), allowNull: true },
    startDate: { type: DataTypes.DATEONLY, allowNull: true },
    endDate: { type: DataTypes.DATEONLY, allowNull: false },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    visitsPerYear: { type: DataTypes.INTEGER, allowNull: true },
    contactName: { type: DataTypes.STRING(120), allowNull: true },
    contactPhone: { type: DataTypes.STRING(40), allowNull: true },
    documentUrl: { type: DataTypes.STRING, allowNull: true },
    remarks: { type: DataTypes.TEXT, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }, // false once renewed or stopped
    doneBy: { type: DataTypes.STRING(150), allowNull: true },
  },
  { indexes: [{ fields: ['endDate'] }] },
);

export default AssetContract;
