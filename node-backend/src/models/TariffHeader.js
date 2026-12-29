import { sequelize, DataTypes } from '../config/database.js';

const TariffHeader = sequelize.define('TariffHeader', {
  hsnCode: { type: DataTypes.STRING, allowNull: false, unique: true },
  dutyType: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.STRING, allowNull: true },
  isGstApplicable: { type: DataTypes.BOOLEAN, defaultValue: true },
  uqc: { type: DataTypes.STRING, allowNull: true, defaultValue: 'KGS' },
  // false: a code that has left the customs tariff (split into finer lines, or its heading was dropped). The line is
  // kept, because old jobs carry it, but new jobs are not offered it. An empty value is an ordinary line.
  isActive: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: true },
});

export default TariffHeader;
