import { sequelize, DataTypes } from '../config/database.js';

// Every .cgm file made from a consol manifest, kept as it was made, and the reply customs gave to it (CHCMI02).
// The file is not rebuilt later: what is here is what went to customs.

const ConsolManifestFiling = sequelize.define(
  'ConsolManifestFiling',
  {
    manifestId: { type: DataTypes.INTEGER, allowNull: false },
    kind: { type: DataTypes.STRING(1), allowNull: false }, // F fresh, S supplementary, A amendment, D delete
    fileName: { type: DataTypes.STRING(100), allowNull: true },
    controlNo: { type: DataTypes.STRING(20), allowNull: true }, // in the header and trailer of the file
    content: { type: DataTypes.TEXT, allowNull: true },
    lines: { type: DataTypes.TEXT, allowNull: true }, // JSON: which lines went and as what, [{ houseId, hawbNo, type }] + master
    madeBy: { type: DataTypes.STRING(100), allowNull: true },
    result: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'WAITING' }, // WAITING ACCEPTED REJECTED
    replyFileName: { type: DataTypes.STRING(150), allowNull: true },
    replyContent: { type: DataTypes.TEXT, allowNull: true },
    replyErrors: { type: DataTypes.TEXT, allowNull: true }, // JSON: [{ hawbNo, code, text }]
    replyBy: { type: DataTypes.STRING(100), allowNull: true },
    replyAt: { type: DataTypes.DATE, allowNull: true },
  },
  {
    tableName: 'ConsolManifestFilings',
    indexes: [{ fields: ['manifestId'] }],
  },
);

export default ConsolManifestFiling;
