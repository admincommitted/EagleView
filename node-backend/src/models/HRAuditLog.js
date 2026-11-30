import { sequelize, DataTypes } from '../config/database.js';
import { jsonColumn } from './jsonColumn.js';

const HRAuditLog = sequelize.define('HRAuditLog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  actionType: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  employeeId: {
    type: DataTypes.STRING,
  },
  performedBy: {
    type: DataTypes.STRING,
  },
  details: jsonColumn('details'),
});

export default HRAuditLog;
