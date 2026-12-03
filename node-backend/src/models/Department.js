import { sequelize, DataTypes } from '../config/database.js';

const Department = sequelize.define('Department', {
  code: { type: DataTypes.STRING(30), allowNull: true, unique: true },
  name: { type: DataTypes.STRING(120), allowNull: false, unique: true },
  desc: { type: DataTypes.TEXT, allowNull: true },
  head_name: { type: DataTypes.STRING(120), allowNull: true },
  head_email: { type: DataTypes.STRING(255), allowNull: true },
  head_number: { type: DataTypes.STRING(120), allowNull: true },
  isactive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
});

export default Department;
