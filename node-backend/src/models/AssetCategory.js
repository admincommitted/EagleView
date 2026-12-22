import { sequelize, DataTypes } from '../config/database.js';

// A kind of asset (Laptop, Car, Weighing Machine ...) and the extra boxes its assets carry. New kinds and new boxes are
// added from the screen, no code change. fields is JSON:
//   [{ key, label, type: text | number | date | select | yesno, options: [..], required, alert }]
// alert: a date box whose day comes in the expiry alert (insurance, PUC, stamping ...).
// trackBy UNIT: one asset per piece (laptop, chair); COUNT: one row with a quantity per place (fans, lights).
const AssetCategory = sequelize.define(
  'AssetCategory',
  {
    code: { type: DataTypes.STRING(6), allowNull: false, unique: true }, // the asset code prefix, e.g. LAP -> LAP-0001
    name: { type: DataTypes.STRING(80), allowNull: false, unique: true },
    groupName: { type: DataTypes.STRING(40), allowNull: true }, // IT, Vehicle, Electrical, Furniture, Machine, Software
    trackBy: { type: DataTypes.STRING(5), allowNull: false, defaultValue: 'UNIT' },
    fields: { type: DataTypes.TEXT, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 100 },
  },
  {},
);

export default AssetCategory;
