import { sequelize, DataTypes } from '../config/database.js';

// Air consol manifest (CGM): what a consol agent files with customs for one MAWB and its house waybills
// (ICES message CMCHI01, file .cgm). One row here is one MAWB; its houses are in ConsolManifestHouses and every file
// made from it, with the reply customs gave, in ConsolManifestFilings.
// Dates are kept as YYYY-MM-DD text, as the screens send them; the file writer turns them into DDMMYYYY.

const ConsolManifest = sequelize.define(
  'ConsolManifest',
  {
    manifestNo: { type: DataTypes.STRING(30), allowNull: true }, // our own number, CGM/00012 (given after the first save)
    branchId: { type: DataTypes.INTEGER, allowNull: true },
    financialYearId: { type: DataTypes.INTEGER, allowNull: true },
    customHouse: { type: DataTypes.STRING(6), allowNull: false }, // INDEL4
    consolAgentId: { type: DataTypes.STRING(16), allowNull: true }, // CARN: PAN + CN + location, e.g. AAAAA0000ACNDEL4
    icegateId: { type: DataTypes.STRING(30), allowNull: true }, // the sender in the file header
    mawbNo: { type: DataTypes.STRING(20), allowNull: false }, // digits only, 17612345675
    mawbDate: { type: DataTypes.STRING(10), allowNull: true },
    flightNo: { type: DataTypes.STRING(15), allowNull: true },
    flightOriginDate: { type: DataTypes.STRING(10), allowNull: true },
    originPort: { type: DataTypes.STRING(3), allowNull: true },
    destinationPort: { type: DataTypes.STRING(3), allowNull: true },
    shipmentType: { type: DataTypes.STRING(1), allowNull: true, defaultValue: 'T' }, // T total, P part, S split
    totalPackages: { type: DataTypes.INTEGER, allowNull: true },
    grossWeight: { type: DataTypes.FLOAT, allowNull: true }, // always KGS
    itemDescription: { type: DataTypes.STRING(30), allowNull: true },
    igmNo: { type: DataTypes.STRING(7), allowNull: true }, // filled by hand, or from the reply of customs
    igmDate: { type: DataTypes.STRING(10), allowNull: true },
    // DRAFT -> FILE_MADE (a file is waiting for its reply) -> ACCEPTED / REJECTED; DELETED after an accepted delete
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'DRAFT' },
    // true once customs accepted the MAWB: from then on its number cannot change (an amendment keeps the keys)
    filed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    remarks: { type: DataTypes.STRING(500), allowNull: true },
    createdBy: { type: DataTypes.STRING(100), allowNull: true },
    updatedBy: { type: DataTypes.STRING(100), allowNull: true },
  },
  {
    tableName: 'ConsolManifests',
    indexes: [{ fields: ['mawbNo'] }, { fields: ['branchId', 'financialYearId'] }],
  },
);

export default ConsolManifest;
