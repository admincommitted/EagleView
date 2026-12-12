import { sequelize, DataTypes } from '../config/database.js';

/**
 * A Cargo Summary Notification (SCMTR message SACHM22): what a consolidator tells customs about the master BLs of one
 * vessel call and the house BLs under them. One row is one CSN; its BLs are in CsnBls, the files made in CsnFilings.
 */
const CsnJob = sequelize.define(
  'CsnJob',
  {
    jobNo: { type: DataTypes.STRING(30), allowNull: true }, // CSN/00012
    branchId: { type: DataTypes.INTEGER, allowNull: true },
    financialYearId: { type: DataTypes.INTEGER, allowNull: true },
    direction: { type: DataTypes.STRING(6), allowNull: false, defaultValue: 'IMPORT' }, // IMPORT (event SCE) or EXPORT (SCX)
    customHouse: { type: DataTypes.STRING(6), allowNull: false }, // port of reporting, INNSA1
    icegateId: { type: DataTypes.STRING(30), allowNull: true }, // sender of the file
    submitterType: { type: DataTypes.STRING(4), allowNull: true, defaultValue: 'ANC' },
    submitterCode: { type: DataTypes.STRING(15), allowNull: true }, // the code customs registered the office under
    authPan: { type: DataTypes.STRING(10), allowNull: true }, // PAN of the authorised person
    vesselName: { type: DataTypes.STRING(60), allowNull: true }, // for the office; the file carries the IMO number
    vesselImo: { type: DataTypes.STRING(25), allowNull: true },
    transportMeansType: { type: DataTypes.STRING(2), allowNull: true, defaultValue: '10' }, // 10 IMO vessel, 11 not IMO
    voyageNo: { type: DataTypes.STRING(10), allowNull: true },
    conveyanceRef: { type: DataTypes.STRING(35), allowNull: true }, // vessel call number (VCN) of the port
    csnNo: { type: DataTypes.STRING(7), allowNull: true }, // given by customs on acceptance
    csnDate: { type: DataTypes.STRING(10), allowNull: true },
    status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'DRAFT' }, // DRAFT FILE_MADE ACCEPTED REJECTED
    filed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // customs has accepted the Fresh file
    remarks: { type: DataTypes.STRING(500), allowNull: true },
    createdBy: { type: DataTypes.STRING(100), allowNull: true },
    updatedBy: { type: DataTypes.STRING(100), allowNull: true },
  },
  { tableName: 'CsnJobs', indexes: [{ fields: ['branchId', 'status'] }] },
);

export default CsnJob;
