import { sequelize, DataTypes } from '../config/database.js';

// Which assets a contract (AMC, insurance ...) covers.
const AssetContractLink = sequelize.define(
  'AssetContractLink',
  {
    contractId: { type: DataTypes.INTEGER, allowNull: false },
    assetId: { type: DataTypes.INTEGER, allowNull: false },
  },
  { indexes: [{ fields: ['contractId'] }, { fields: ['assetId'] }] },
);

export default AssetContractLink;
