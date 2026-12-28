import { sequelize, DataTypes } from '../config/database.js';

const DutyNotifDetail = sequelize.define('DutyNotifDetail', {
  serialNo: { type: DataTypes.STRING, allowNull: false },
  tariffHead: { type: DataTypes.STRING, allowNull: true },
  specificSeries: { type: DataTypes.STRING, allowNull: true },
  effectiveDate: { type: DataTypes.DATEONLY, allowNull: true },
  dutyRate: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
  itemDescription: { type: DataTypes.STRING, allowNull: true, defaultValue: '' },
  conditionNo: { type: DataTypes.STRING, allowNull: true, defaultValue: '' },
  // The serial as iCAFFE's Notification Master keeps it. Effective duty: dutyRate above is its rate %, and these are
  // its flag (Advalorem, Specific, Difference, Lower, Higher ...), amount per unit and the unit of that amount.
  dutyFlag: { type: DataTypes.STRING, allowNull: true },
  dutyAmount: { type: DataTypes.DECIMAL(14, 2), allowNull: true, defaultValue: 0 },
  dutyUqc: { type: DataTypes.STRING, allowNull: true },
  // Additional Duty (CVD) of the same serial
  cvdFlag: { type: DataTypes.STRING, allowNull: true },
  cvdRate: { type: DataTypes.DECIMAL(7, 2), allowNull: true, defaultValue: 0 },
  cvdAmount: { type: DataTypes.DECIMAL(14, 2), allowNull: true, defaultValue: 0 },
  cvdUqc: { type: DataTypes.STRING, allowNull: true },
  // C customs, D additional CVD, F safeguard, G aggregate, R re-import, S SAPTA, W social welfare surcharge
  subType: { type: DataTypes.STRING, allowNull: true },
  isConditional: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: false },
  countryFlag: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: false },
});

export default DutyNotifDetail;
