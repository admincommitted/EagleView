import { sequelize, DataTypes } from '../config/database.js';

const Asset = sequelize.define('Asset', {
  assetName: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT },
  photoUrl: { type: DataTypes.STRING },
  status: { type: DataTypes.ENUM('IN_STOCK', 'ASSIGNED', 'DISCARDED'), defaultValue: 'IN_STOCK' },
  assignedTo: { type: DataTypes.STRING },
  // the user of EagleView who holds it, chosen from the user list (assignedTo keeps his name as it was that day);
  // empty on an asset given out before that, until "Match old names" finds its user
  assignedUserId: { type: DataTypes.INTEGER },
  assignedDepartment: { type: DataTypes.STRING },
  branch: { type: DataTypes.STRING, defaultValue: 'Head Office' },
  category: { type: DataTypes.STRING, defaultValue: 'General' },
  assetTag: { type: DataTypes.STRING },
  discardReason: { type: DataTypes.TEXT },
  purchaseValue: { type: DataTypes.DECIMAL(15, 2) },
  sourcePurchaseId: { type: DataTypes.INTEGER }, // Link to PurchaseRequest if applicable
  warrantyExpiryDate: { type: DataTypes.DATEONLY },
  billUrl: { type: DataTypes.STRING },
  discardPhotoUrl: { type: DataTypes.STRING },
  // one asset per unit received: 10 mice on a PO line become 10 assets with the same poItemId
  poItemId: { type: DataTypes.INTEGER },
  inwardDate: { type: DataTypes.DATEONLY },
  assignedDate: { type: DataTypes.DATEONLY },
  // the warranty date the alert mail last went out for (so one asset is mailed once per warranty date)
  warrantyAlertFor: { type: DataTypes.DATEONLY },
  // the asset register: its category (Laptop, Car ...) with that category's boxes in details (JSON), brand / model /
  // serial, own or rented, where it is, several photos and documents (JSON lists), quantity for counted items
  categoryId: { type: DataTypes.INTEGER },
  brand: { type: DataTypes.STRING(80) },
  model: { type: DataTypes.STRING(120) },
  serialNo: { type: DataTypes.STRING(120) },
  ownership: { type: DataTypes.STRING(5), defaultValue: 'OWN' }, // OWN | RENT | LEASE
  rentVendor: { type: DataTypes.STRING(150) },
  rentAmount: { type: DataTypes.DECIMAL(15, 2) },
  rentTill: { type: DataTypes.DATEONLY },
  location: { type: DataTypes.STRING(150) }, // floor / room / shed
  quantity: { type: DataTypes.INTEGER, defaultValue: 1 },
  vendorName: { type: DataTypes.STRING(150) },
  billNo: { type: DataTypes.STRING(60) },
  details: { type: DataTypes.TEXT },
  photos: { type: DataTypes.TEXT },
  documents: { type: DataTypes.TEXT },
});

export default Asset;
