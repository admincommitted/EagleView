import type { PoDecision, PoPriority, PoStatus } from '@/constants/purchase';

/** A line of User Management: what the user may do in one module or screen. */
export interface ModuleRight {
  moduleName: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface VendorDraft {
  vendorName: string;
  gstNumber: string;
  contactEmail: string;
  phone: string;
  address: string;
}

export type Vendor = { id: number } & { [Field in keyof VendorDraft]: string | null };

/** The amounts come as text when the database keeps them as decimals. */
type Amount = number | string | null;

export interface PoItem {
  id: number;
  itemName: string;
  departmentId: number | null;
  department: string | null;
  employeeName: string | null;
  quantity: Amount;
  unitPrice: Amount;
  gstRate: Amount;
  isReceived?: boolean;
  /** STOCK = it went into consumable stock */
  receivedAs?: 'ASSETS' | 'STOCK' | null;
  Department?: { id: number; name: string } | null;
}

export interface PurchaseOrder {
  id: number;
  poNumber: string;
  status: PoStatus;
  totalAmount: Amount;
  branch: string | null;
  category: string | null;
  priority: string | null;
  /** the remarks of the one who made it */
  justification: string | null;
  directorRemarks: string | null;
  quoteFilePath: string | null;
  createdByName: string | null;
  submittedAt: string | null;
  actionAt: string | null;
  createdAt: string;
  updatedAt: string;
  VendorID: number | null;
  Vendor: Vendor | null;
  items: PoItem[];
}

export interface PoQuery {
  page: number;
  pageSize: number;
  search?: string;
  status: string;
  branch: string;
}

export interface PoPage {
  rows: PurchaseOrder[];
  total: number;
}

/** An item as it is typed: the numbers stay text until the PO is sent. */
export interface PoItemDraft {
  itemName: string;
  departmentId: string;
  department: string;
  employeeName: string;
  quantity: string;
  unitPrice: string;
  gstRate: string;
}

export interface PoFields {
  vendorId: number;
  branch: string;
  category: string;
  priority: PoPriority;
  justification: string;
  /** the items as JSON */
  items: string;
}

export interface PoDecisionDraft {
  status: PoDecision;
  remarks: string;
}

/** An item bought before, offered while its name is typed. */
export interface PastItem {
  itemName: string;
  unitPrice: Amount;
  gstRate: Amount;
  lastPurchased: string;
  poNumber: string;
}

export interface Department {
  id: number;
  name: string;
  code: string | null;
}
