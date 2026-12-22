import { sequelize, DataTypes } from '../config/database.js';

// One line of an asset's history: received into stock, given to someone, taken back, or discarded. Kept for good -
// the asset itself only holds who has it now.
const AssetAssignment = sequelize.define(
  'AssetAssignment',
  {
    assetId: { type: DataTypes.INTEGER, allowNull: false },
    action: { type: DataTypes.STRING(20), allowNull: false }, // INWARD | ASSIGN | TRANSFER | RETURN | DISCARD | MOVE | REPAIR_OUT | REPAIR_BACK
    assignedTo: { type: DataTypes.STRING(150), allowNull: true }, // the employee, typed by hand
    department: { type: DataTypes.STRING(150), allowNull: true },
    actionDate: { type: DataTypes.DATEONLY, allowNull: false },
    remarks: { type: DataTypes.TEXT, allowNull: true },
    doneBy: { type: DataTypes.STRING(150), allowNull: true }, // the login that did it
    branch: { type: DataTypes.STRING(150), allowNull: true }, // the branch the asset went to (assign / move)
  },
  { indexes: [{ fields: ['assetId'] }, { fields: ['actionDate'] }] },
);

export default AssetAssignment;
