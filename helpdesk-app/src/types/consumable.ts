import type { ConsumptionGroup, EntryType } from '@/constants/consumables';

/** Paper, toner, pantry ...: kept as a count, not piece by piece. */
export interface ConsumableItem {
  id: number;
  name: string;
  unit: string;
  category: string | null;
  /** at or under it the item is low; 0 = no alert. A decimal comes as text. */
  minLevel: number | string;
  isActive: boolean;
}

export interface ConsumableDraft {
  name: string;
  unit: string;
  category: string;
  minLevel: string;
  isActive: boolean;
}

/** What one branch has of an item. */
export interface ConsumableStock {
  itemId: number;
  name: string;
  unit: string;
  category: string | null;
  /** empty when the item was never in stock */
  branch: string;
  inQty: number;
  outQty: number;
  balance: number;
  /** the average */
  rate: number;
  value: number;
  minLevel: number;
  low: boolean;
}

/** One item of a slip. */
export interface ConsumableEntry {
  id: number;
  itemId: number;
  branch: string;
  type: EntryType;
  qty: number | string;
  amount: number | string | null;
  entryDate: string;
  refNo: string | null;
  vendorName: string | null;
  billNo: string | null;
  issuedTo: string | null;
  department: string | null;
  purpose: string | null;
  remarks: string | null;
  /** it came from a purchase order, and can not be deleted */
  poItemId: number | null;
  poNumber: string | null;
  doneBy: string | null;
  itemName: string;
  unit: string;
}

export interface LedgerLine extends Omit<ConsumableEntry, 'itemName' | 'unit'> {
  inQty: number;
  outQty: number;
  balance: number;
}

export interface Ledger {
  item: ConsumableItem;
  opening: number;
  rows: LedgerLine[];
  closing: number;
}

/** What was issued of an item to one department, employee or branch. */
export interface ConsumptionLine {
  group: string;
  itemId: number;
  item: string;
  unit: string;
  qty: number;
  value: number;
  slips: number;
}

/** `branch` is ALL for every branch. */
interface PeriodQuery {
  branch: string;
  from: string;
  to: string;
}

export interface EntryQuery extends PeriodQuery {
  type: string;
}

export interface LedgerQuery extends PeriodQuery {
  itemId: number;
}

export interface ConsumptionQuery extends PeriodQuery {
  by: ConsumptionGroup;
}

/** What is typed on a slip; each kind of slip uses some of it. */
export interface SlipFields {
  branch: string;
  fromBranch: string;
  toBranch: string;
  date: string;
  vendorName: string;
  billNo: string;
  issuedTo: string;
  department: string;
  purpose: string;
  reason: string;
  remarks: string;
}

/** An item on a slip as it is typed; `qty` is what was counted on a physical count. */
export interface SlipLineDraft {
  key: number;
  itemId: number | null;
  qty: string;
  rate: string;
}

/** Without an itemId a new item is made from the name and the unit. */
export interface ConsumableTarget {
  itemId: number | null;
  newItemName: string;
  unit: string;
}

export interface LowStockMail {
  enabled: boolean;
  /** addresses with commas between them */
  to: string;
}
