import type { PoItem, PoItemDraft, PurchaseOrder } from '@/types/purchase';

export const rupees = (amount: number | string | null) =>
  `₹${(Number(amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type ItemAmounts = Pick<PoItem | PoItemDraft, 'quantity' | 'unitPrice' | 'gstRate'>;

export function amountsOf(item: ItemAmounts) {
  const base = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
  const gst = (base * (Number(item.gstRate) || 0)) / 100;
  return { gst, total: base + gst };
}

export const totalsOf = (items: ItemAmounts[]) =>
  items.map(amountsOf).reduce((sum, one) => ({ gst: sum.gst + one.gst, total: sum.total + one.total }), {
    gst: 0,
    total: 0,
  });

/** "DELL LAPTOP (+2 more)" */
export function itemsText({ items }: PurchaseOrder) {
  if (items.length === 0) return 'No items';
  return items.length === 1 ? items[0].itemName : `${items[0].itemName} (+${items.length - 1} more)`;
}

/** A PO can be changed until it is approved or rejected; the server refuses the rest. */
export const canBeEdited = (order: PurchaseOrder) => ['Draft', 'Pending Approval', 'Hold'].includes(order.status);
export const canBeSentAgain = (order: PurchaseOrder) => order.status === 'Pending Approval';
export const canBeDeleted = (order: PurchaseOrder) => ['Draft', 'Pending Approval'].includes(order.status);
export const canBeDecided = (order: PurchaseOrder) => ['Pending Approval', 'Hold'].includes(order.status);

export const NEW_ITEM: PoItemDraft = {
  itemName: '',
  departmentId: '',
  department: '',
  employeeName: '',
  quantity: '1',
  unitPrice: '',
  gstRate: '0',
};

const numberText = (value: number | string | null) => String(Number(value) || 0);

export const itemDraftOf = (item: PoItem): PoItemDraft => ({
  itemName: item.itemName,
  departmentId: item.departmentId ? String(item.departmentId) : '',
  department: item.department || item.Department?.name || '',
  employeeName: item.employeeName ?? '',
  quantity: numberText(item.quantity),
  unitPrice: numberText(item.unitPrice),
  gstRate: numberText(item.gstRate),
});

export type ItemErrors = Partial<Record<keyof PoItemDraft, string>>;

const isNumber = (text: string) => text !== '' && Number.isFinite(Number(text));

/** What is wrong with an item, field by field; empty when it can be saved. */
export function itemErrorsOf(item: PoItemDraft, needsDepartment: boolean): ItemErrors {
  const errors: ItemErrors = {};
  if (!item.itemName.trim()) errors.itemName = 'Enter the item name';
  if (needsDepartment && !item.departmentId && !item.department) errors.departmentId = 'Choose the department';
  if (!isNumber(item.quantity) || Number(item.quantity) < 1) errors.quantity = 'At least 1';
  if (!isNumber(item.unitPrice)) errors.unitPrice = 'Enter the price';
  if (!isNumber(item.gstRate) || Number(item.gstRate) > 100) errors.gstRate = '0 to 100';
  return errors;
}
