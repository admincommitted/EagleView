import { sequelize, DataTypes } from '../config/database.js';

const License = sequelize.define('License', {
  licenseNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
  partyId: { type: DataTypes.INTEGER, allowNull: true },
  partyName: { type: DataTypes.STRING, allowNull: false },
  licenseType: { type: DataTypes.STRING, allowNull: false },
  validUpTo: { type: DataTypes.DATEONLY, allowNull: true },
  // as iCAFFE's Licence master (columns added at start by ensureColumns; older licences have them empty)
  iecNo: { type: DataTypes.STRING(10), allowNull: true },
  licenseDate: { type: DataTypes.DATEONLY, allowNull: true },
  regNo: { type: DataTypes.STRING(25), allowNull: true },
  regDate: { type: DataTypes.DATEONLY, allowNull: true },
  schemeCode: { type: DataTypes.STRING(2), allowNull: true },
  totalCif: { type: DataTypes.DECIMAL(18, 2), allowNull: true },
  cifCurrency: { type: DataTypes.STRING(3), allowNull: true },
  // What iCAFFE's Licence Master of the Import side also keeps of a licence: the port it is registered at, whether it
  // is debited by quantity (Q) or by duty (D, with the duty it allows), whether the additional duty is exempted too
  // (Y / N / E) and the notification + serial the licence is used under.
  uniqueRefNo: { type: DataTypes.STRING(50), allowNull: true },
  portCode: { type: DataTypes.STRING(6), allowNull: true },
  baseOn: { type: DataTypes.STRING(1), allowNull: true, defaultValue: 'Q' },
  dutyTotal: { type: DataTypes.DECIMAL(18, 2), allowNull: true },
  addlDutyExemption: { type: DataTypes.STRING(1), allowNull: true },
  notificationNo: { type: DataTypes.STRING(10), allowNull: true },
  notificationSrNo: { type: DataTypes.STRING(10), allowNull: true },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
});

export default License;
