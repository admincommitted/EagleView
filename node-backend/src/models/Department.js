import { sequelize, DataTypes } from '../config/database.js';

const Department = sequelize.define('Department', {
  // optional and unique when given: the service checks it, and on MS SQL a filtered unique index keeps it
  // (modules/master/department/departmentCodeIndex.js) - a plain unique column would take only one empty code
  code: { type: DataTypes.STRING(30), allowNull: true },
  name: { type: DataTypes.STRING(120), allowNull: false, unique: true },
  desc: { type: DataTypes.TEXT, allowNull: true },
  head_name: { type: DataTypes.STRING(120), allowNull: true },
  head_email: { type: DataTypes.STRING(255), allowNull: true },
  head_number: { type: DataTypes.STRING(120), allowNull: true },
  isactive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
});

export default Department;
