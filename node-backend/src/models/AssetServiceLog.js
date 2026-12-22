import { sequelize, DataTypes } from '../config/database.js';

// Routine upkeep of an asset: a car service, AC gas, a UPS battery, a generator service, a weighing machine
// calibration. nextDueDate (when given) comes in the expiry alert until a newer line of the same kind is saved.
const AssetServiceLog = sequelize.define(
  'AssetServiceLog',
  {
    assetId: { type: DataTypes.INTEGER, allowNull: false },
    serviceType: { type: DataTypes.STRING(60), allowNull: false },
    serviceDate: { type: DataTypes.DATEONLY, allowNull: false },
    vendorName: { type: DataTypes.STRING(150), allowNull: true },
    cost: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    reading: { type: DataTypes.STRING(40), allowNull: true }, // odometer km / running hours / meter reading
    nextDueDate: { type: DataTypes.DATEONLY, allowNull: true },
    remarks: { type: DataTypes.TEXT, allowNull: true },
    doneBy: { type: DataTypes.STRING(150), allowNull: true },
  },
  { indexes: [{ fields: ['assetId'] }, { fields: ['nextDueDate'] }] },
);

export default AssetServiceLog;
