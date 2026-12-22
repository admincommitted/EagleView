import { sequelize, DataTypes } from '../config/database.js';

// One line of consumable stock moving at a branch. qty is always positive; the type says which way it went:
//   IN (bought / opening), ISSUE (given to someone), TRANSFER_OUT / TRANSFER_IN (between branches),
//   ADJUST_PLUS / ADJUST_MINUS (physical count differs from the books).
// Lines saved together (one stock-in bill, one issue slip) share a refNo.
const ConsumableEntry = sequelize.define(
  'ConsumableEntry',
  {
    itemId: { type: DataTypes.INTEGER, allowNull: false },
    branch: { type: DataTypes.STRING(150), allowNull: false },
    type: { type: DataTypes.STRING(15), allowNull: false },
    qty: { type: DataTypes.DECIMAL(15, 3), allowNull: false },
    rate: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    entryDate: { type: DataTypes.DATEONLY, allowNull: false },
    refNo: { type: DataTypes.STRING(30), allowNull: true },
    vendorName: { type: DataTypes.STRING(150), allowNull: true },
    billNo: { type: DataTypes.STRING(60), allowNull: true },
    issuedTo: { type: DataTypes.STRING(150), allowNull: true }, // the employee, typed by hand
    department: { type: DataTypes.STRING(150), allowNull: true },
    purpose: { type: DataTypes.STRING(250), allowNull: true },
    remarks: { type: DataTypes.TEXT, allowNull: true },
    poItemId: { type: DataTypes.INTEGER, allowNull: true },
    poNumber: { type: DataTypes.STRING(40), allowNull: true },
    doneBy: { type: DataTypes.STRING(150), allowNull: true }, // the login that saved it
  },
  { indexes: [{ fields: ['itemId', 'branch'] }, { fields: ['entryDate'] }, { fields: ['refNo'] }] },
);

export default ConsumableEntry;
