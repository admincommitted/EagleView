import { sequelize, DataTypes } from '../config/database.js';

const POItem = sequelize.define('POItem', {
  itemName: { type: DataTypes.STRING, allowNull: false },
  departmentId: { type: DataTypes.INTEGER, allowNull: true },
  department: { type: DataTypes.STRING(120), allowNull: true },
  employeeName: { type: DataTypes.STRING(120), allowNull: true },
  quantity: { type: DataTypes.INTEGER, allowNull: false },
  unitPrice: { type: DataTypes.DECIMAL(18, 2), allowNull: false },
  gstRate: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
  gstAmount: { type: DataTypes.DECIMAL(18, 2), defaultValue: 0 },
  isReceived: { type: DataTypes.BOOLEAN, defaultValue: false }, // set by Asset Management "Inward"
  receivedAt: { type: DataTypes.DATE },
  // ASSETS (one asset per unit) or STOCK (into consumable stock); empty on lines received before this was kept
  receivedAs: { type: DataTypes.STRING(10), allowNull: true },
});

export default POItem;
