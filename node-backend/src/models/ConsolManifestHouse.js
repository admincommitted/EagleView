import { sequelize, DataTypes } from '../config/database.js';

// One house waybill (HAWB) of an air consol manifest. A line can come from an Import Air docket (docketId / docketNo
// say which) or be typed by hand.

const ConsolManifestHouse = sequelize.define(
  'ConsolManifestHouse',
  {
    manifestId: { type: DataTypes.INTEGER, allowNull: false },
    lineNo: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    hawbNo: { type: DataTypes.STRING(20), allowNull: true },
    hawbDate: { type: DataTypes.STRING(10), allowNull: true },
    originPort: { type: DataTypes.STRING(3), allowNull: true },
    destinationPort: { type: DataTypes.STRING(3), allowNull: true },
    shipmentType: { type: DataTypes.STRING(1), allowNull: true, defaultValue: 'T' },
    totalPackages: { type: DataTypes.INTEGER, allowNull: true },
    grossWeight: { type: DataTypes.FLOAT, allowNull: true },
    itemDescription: { type: DataTypes.STRING(30), allowNull: true },
    docketId: { type: DataTypes.INTEGER, allowNull: true },
    docketNo: { type: DataTypes.STRING(100), allowNull: true },
    // where the line stands with customs: NEW (never accepted), FILED (accepted), DELETED (an accepted delete)
    state: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'NEW' },
    // a FILED line that was changed on screen since: it goes into the next amendment
    // (not called "changed": every Sequelize row already has a changed() of its own)
    needsAmend: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  {
    tableName: 'ConsolManifestHouses',
    indexes: [{ fields: ['manifestId'] }, { fields: ['hawbNo'] }],
  },
);

export default ConsolManifestHouse;
