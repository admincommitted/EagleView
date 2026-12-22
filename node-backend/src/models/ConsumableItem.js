import { sequelize, DataTypes } from '../config/database.js';

// A consumable kept by count, not one by one: A4 paper, toner, pens, tea, cleaning material. The stock itself is the
// sum of its ConsumableEntries per branch; minLevel is the count at which it shows as low stock.
const ConsumableItem = sequelize.define(
  'ConsumableItem',
  {
    name: { type: DataTypes.STRING(150), allowNull: false, unique: true },
    unit: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'PCS' },
    category: { type: DataTypes.STRING(100), allowNull: true },
    minLevel: { type: DataTypes.DECIMAL(15, 3), allowNull: false, defaultValue: 0 },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  {},
);

export default ConsumableItem;
