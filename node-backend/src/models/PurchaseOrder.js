import { sequelize, DataTypes } from '../config/database.js';

const PurchaseOrder = sequelize.define('PurchaseOrder', {
  poNumber: { type: DataTypes.STRING, unique: true },
  date: { type: DataTypes.DATEONLY },
  totalAmount: { type: DataTypes.DECIMAL(18, 2) },
  status: { type: DataTypes.ENUM('Draft', 'Pending Approval', 'Approved', 'Rejected', 'Hold'), defaultValue: 'Draft' },
  justification: { type: DataTypes.TEXT },
  directorRemarks: { type: DataTypes.TEXT },
  quoteFilePath: { type: DataTypes.STRING },
  branch: { type: DataTypes.STRING },
  category: { type: DataTypes.STRING },
  priority: { type: DataTypes.STRING },
  submittedAt: { type: DataTypes.DATE }, // set by the routes
  actionAt: { type: DataTypes.DATE },
  // 1 for the first approval request, +1 each time the PO is modified: older e-mail links stop working
  approvalRound: { type: DataTypes.INTEGER, defaultValue: 1 },
  // who raised the PO (the logged-in user) - gets the approved / rejected / on-hold mail
  createdById: { type: DataTypes.INTEGER },
  createdByName: { type: DataTypes.STRING },
  createdByEmail: { type: DataTypes.STRING },
  // the EagleView address the PO was raised from: the "Open PO" button of that mail points there
  appUrl: { type: DataTypes.STRING },
});

export default PurchaseOrder;
