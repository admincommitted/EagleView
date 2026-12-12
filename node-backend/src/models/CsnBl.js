import { sequelize, DataTypes } from '../config/database.js';

/**
 * One bill of lading of a CSN: a master BL (parentId empty) or a house BL under it. What the register searches and
 * totals is in columns; the rest of the BL (parties, places, goods, containers, itinerary) is kept in details as JSON.
 */
const CsnBl = sequelize.define(
  'CsnBl',
  {
    jobId: { type: DataTypes.INTEGER, allowNull: false },
    parentId: { type: DataTypes.INTEGER, allowNull: true }, // the master BL of a house BL
    level: { type: DataTypes.STRING(1), allowNull: false, defaultValue: 'M' }, // M master, H house
    lineNo: { type: DataTypes.INTEGER, allowNull: true }, // line no of a master, sub-line no of a house
    blNo: { type: DataTypes.STRING(20), allowNull: true },
    blDate: { type: DataTypes.STRING(10), allowNull: true },
    consolidated: { type: DataTypes.STRING(1), allowNull: true }, // C consolidated, S straight, H house
    prevDec: { type: DataTypes.STRING(1), allowNull: true }, // N none, Y yes, C by CSN, S one shipping bill, B several
    typOfCrgo: { type: DataTypes.STRING(2), allowNull: true }, // IM EX TR CG
    crgoMvmt: { type: DataTypes.STRING(2), allowNull: true }, // LC TI TC DT FT
    packages: { type: DataTypes.INTEGER, allowNull: true },
    grossWeight: { type: DataTypes.DECIMAL(12, 3), allowNull: true },
    docketId: { type: DataTypes.INTEGER, allowNull: true }, // the sea docket this house came from
    docketNo: { type: DataTypes.STRING(100), allowNull: true },
    cin: { type: DataTypes.STRING(20), allowNull: true }, // MCIN / PCIN customs gave for this BL
    state: { type: DataTypes.STRING(8), allowNull: false, defaultValue: 'NEW' }, // NEW FILED DELETED
    needsAmend: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // filed, then changed here
    toDelete: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // filed, to be deleted by the next amendment
    details: { type: DataTypes.TEXT, allowNull: true },
  },
  { tableName: 'CsnBls', indexes: [{ fields: ['jobId'] }, { fields: ['blNo'] }] },
);

export default CsnBl;
