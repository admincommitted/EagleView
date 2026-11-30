import { sequelize, DataTypes } from '../config/database.js';
import { jsonColumn } from './jsonColumn.js';

const MasterData = sequelize.define('MasterData', {
  category: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  code: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  extraInfo: jsonColumn('extraInfo', { allowNull: true }),
});

export default MasterData;
