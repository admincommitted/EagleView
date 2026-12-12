import { sequelize, DataTypes } from '../config/database.js';

// A copy of every message that went to the airline (XFWB, XFHL, XFZB, XFFM) and of every file that came back from
// it (FSU status files). AwbLog only says "FWB transmitted"; this table keeps what was actually in the file, so it
// can still be read after the AWB was changed, and a status file we could not read is not lost.

const AwbEdiMessage = sequelize.define(
  'AwbEdiMessage',
  {
    awbNumber: { type: DataTypes.STRING(20), allowNull: true }, // master / airline AWB number; empty when a received file names none
    hawbNumber: { type: DataTypes.STRING(40), allowNull: true }, // set for a message about one house
    direction: { type: DataTypes.STRING(3), allowNull: false }, // OUT = we sent it, IN = the airline sent it
    messageType: { type: DataTypes.STRING(10), allowNull: false }, // XFWB XFHL XFZB XFFM FSU
    fileName: { type: DataTypes.STRING(200), allowNull: true },
    content: { type: DataTypes.TEXT, allowNull: true }, // the file as it was sent / received
    status: { type: DataTypes.STRING(20), allowNull: false }, // SENT FAILED | READ NOT_READ
    detail: { type: DataTypes.STRING(500), allowNull: true }, // the server's answer, the error, or the statuses found
    user: { type: DataTypes.STRING(100), allowNull: true },
  },
  {
    tableName: 'AwbEdiMessages',
    indexes: [{ fields: ['awbNumber'] }, { fields: ['direction', 'status'] }],
  },
);

export default AwbEdiMessage;
