import type { AssetStatus, CategoryFieldType, ContractType, HistoryAction, Ownership } from '@/constants/assets';
import type { PersonCard } from './helpdesk';
import type { PurchaseOrder, PoItem } from './purchase';

/** The amounts come as text when the database keeps them as decimals. */
type Amount = number | string | null;

export interface Asset {
  id: number;
  assetTag: string | null;
  assetName: string;
  description: string | null;
  status: AssetStatus;
  category: string | null;
  categoryId: number | null;
  brand: string | null;
  model: string | null;
  serialNo: string | null;
  branch: string | null;
  location: string | null;
  quantity: number | null;
  assignedTo: string | null;
  /** empty when the name was typed before it came from the user list */
  assignedUserId: number | null;
  assignedDepartment: string | null;
  assignedDate: string | null;
  purchaseValue: Amount;
  vendorName: string | null;
  billNo: string | null;
  billUrl: string | null;
  inwardDate: string | null;
  warrantyExpiryDate: string | null;
  ownership: Ownership | null;
  rentVendor: string | null;
  rentAmount: Amount;
  rentTill: string | null;
  sourcePurchaseId: number | null;
  poItemId: number | null;
  discardReason: string | null;
  discardPhotoUrl: string | null;
  /** the boxes of its category: JSON text in the list, read in the asset card */
  details: string | AssetDetails | null;
  createdAt: string;
  /** only in the list, while a vendor has it for repair */
  repair?: AssetRepair;
}

/** The values of a category's boxes by the key of the box. */
export type AssetDetails = Record<string, string>;

/** A box that the assets of a category have besides the usual ones, such as RAM or the insurance date. */
export interface CategoryField {
  key?: string;
  label: string;
  type: CategoryFieldType;
  options?: string[];
  required?: boolean;
  /** a date that comes in Renewals */
  alert?: boolean;
}

export interface AssetCategory {
  id: number;
  code: string;
  name: string;
  groupName: string | null;
  /** UNIT: a code for each piece; COUNT: one asset with a quantity */
  trackBy: 'UNIT' | 'COUNT';
  fields: CategoryField[];
  isActive: boolean;
  sortOrder: number;
}

export type AssetCategoryDraft = Omit<AssetCategory, 'id' | 'sortOrder'> & { id?: number };

export interface AssetRepair {
  id: number;
  assetId: number;
  vendorName: string | null;
  problem: string | null;
  sentDate: string;
  expectedDate: string | null;
  returnDate: string | null;
  cost: Amount;
  status: 'OPEN' | 'CLOSED';
  remarks: string | null;
}

/** A line of the Repairs page: the repair with the asset it is about. */
export interface RepairLine extends AssetRepair {
  assetTag: string;
  assetName: string;
  assignedTo: string;
}

export interface AssetContract {
  id: number;
  contractType: ContractType;
  vendorName: string | null;
  contractNo: string | null;
  startDate: string | null;
  endDate: string;
  amount: Amount;
  visitsPerYear: number | null;
  contactName: string | null;
  contactPhone: string | null;
  documentUrl: string | null;
  remarks: string | null;
  isActive: boolean;
}

export interface ContractLine extends AssetContract {
  assets: Pick<Asset, 'id' | 'assetTag' | 'assetName' | 'branch'>[];
  daysLeft: number;
}

export interface ServiceLine {
  id: number;
  serviceType: string;
  serviceDate: string;
  vendorName: string | null;
  cost: Amount;
  reading: string | null;
  nextDueDate: string | null;
  remarks: string | null;
}

export interface HistoryLine {
  id: number;
  assetId: number;
  action: HistoryAction;
  assignedTo: string | null;
  department: string | null;
  branch: string | null;
  actionDate: string;
  remarks: string | null;
  doneBy: string | null;
  /** only on the page of all assets */
  assetTag?: string | null;
  assetName?: string;
}

export interface AssetDocument {
  name: string;
  url: string;
  addedOn: string;
}

/** Everything about one asset. */
export interface AssetCardData {
  asset: Asset & { details: AssetDetails; photos: string[]; documents: AssetDocument[] };
  category: AssetCategory | null;
  contracts: AssetContract[];
  services: ServiceLine[];
  repairs: AssetRepair[];
  history: HistoryLine[];
}

/** A date coming due: warranty, AMC, insurance, a service ... */
export interface Renewal {
  key: string;
  label: string;
  date: string;
  daysLeft: number;
  /** null on a contract, which can cover several assets */
  assetId: number | null;
  assetTag: string;
  assetName: string;
  branch: string;
  assignedTo: string;
}

/** A user an asset can be given to. */
export interface Employee extends PersonCard {
  id: number;
}

/** The answer of matching the names typed earlier with the users. */
export interface MatchedNames {
  linked: number;
  notFound: { name: string; assets: number }[];
}

/** A line of an approved PO with units that have not come into stock yet. */
export interface InwardLine {
  item: PoItem;
  order: PurchaseOrder;
  units: number;
  inStock: number;
  toReceive: number;
}

/** An asset as it is typed; everything is text until it is sent. */
export interface AssetDraft {
  categoryId: string;
  assetName: string;
  assetTag: string;
  brand: string;
  model: string;
  serialNo: string;
  branch: string;
  location: string;
  quantity: string;
  purchaseValue: string;
  inwardDate: string;
  warrantyExpiryDate: string;
  vendorName: string;
  billNo: string;
  ownership: Ownership;
  rentVendor: string;
  rentAmount: string;
  rentTill: string;
  description: string;
  details: AssetDetails;
}

export interface ContractFields {
  contractType: ContractType;
  vendorName: string;
  contractNo: string;
  startDate: string;
  endDate: string;
  amount: string;
  visitsPerYear: string;
  contactName: string;
  contactPhone: string;
  remarks: string;
}

export interface HistoryQuery {
  from: string;
  to: string;
  action: string;
  department: string;
  person: string;
}

export interface RepairQuery {
  status: string;
  from: string;
  to: string;
}
