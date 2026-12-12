import { sequelize, DataTypes } from '../config/database.js';

/** A CSN file as it was made (kept word for word) and what customs answered to it. */
const CsnFiling = sequelize.define(
  'CsnFiling',
  {
    jobId: { type: DataTypes.INTEGER, allowNull: false },
    kind: { type: DataTypes.STRING(1), allowNull: false }, // F fresh, A amendment
    event: { type: DataTypes.STRING(4), allowNull: false }, // SCE entry, SCX exit, SCA amendment
    fileName: { type: DataTypes.STRING(150), allowNull: true },
    content: { type: DataTypes.TEXT, allowNull: true },
    lines: { type: DataTypes.TEXT, allowNull: true }, // JSON: which BLs went in the file, and as what (S / U / D)
    madeBy: { type: DataTypes.STRING(100), allowNull: true },
    result: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'WAITING' }, // WAITING ACCEPTED REJECTED
    replyFileName: { type: DataTypes.STRING(150), allowNull: true },
    replyContent: { type: DataTypes.TEXT, allowNull: true },
    replyErrors: { type: DataTypes.TEXT, allowNull: true }, // JSON list of { code, text, where }
    replyBy: { type: DataTypes.STRING(100), allowNull: true },
    replyAt: { type: DataTypes.DATE, allowNull: true },
    // sent straight to ICEGATE (SCMTR Open API): the id ICEGATE gave for the upload, and the signed file as it went
    uniqueId: { type: DataTypes.STRING(60), allowNull: true },
    sentAt: { type: DataTypes.DATE, allowNull: true },
    sentBy: { type: DataTypes.STRING(100), allowNull: true },
    sentAs: { type: DataTypes.STRING(60), allowNull: true }, // the ICEGATE ID: the answer must be asked with the same one
    signedBy: { type: DataTypes.STRING(200), allowNull: true }, // the name on the DSC
    signedFileName: { type: DataTypes.STRING(160), allowNull: true },
    signedContent: { type: DataTypes.TEXT, allowNull: true },
    icegateStatus: { type: DataTypes.STRING(300), allowNull: true }, // what ICEGATE said last about the upload
    icegateAskedAt: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'CsnFilings', indexes: [{ fields: ['jobId'] }] },
);

export default CsnFiling;
