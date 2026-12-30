import type { EntryType } from '@/constants/consumables';
import type { Tone } from '@/constants/tones';
import type { ConsumableEntry, ConsumableStock, ConsumptionLine } from '@/types/consumable';

type Quantity = number | string | null;

/** At most three decimals, as the server keeps it. */
export const qtyText = (qty: Quantity) => String(Math.round((Number(qty) || 0) * 1000) / 1000);
export const withUnit = (qty: Quantity, unit: string) => `${qtyText(qty)} ${unit}`;
export const signedQty = (qty: number) => (qty > 0 ? `+${qtyText(qty)}` : qtyText(qty));

export const isIncoming = (type: EntryType) => ['IN', 'TRANSFER_IN', 'ADJUST_PLUS'].includes(type);

/** Green when the stock went up, orange when it went down. */
export const entryToneOf = (type: EntryType): Tone => (isIncoming(type) ? 'green' : 'orange');

const has = (typed: string, values: (string | null)[]) =>
  values.some((value) => (value ?? '').toLowerCase().includes(typed.trim().toLowerCase()));

export const stockMatches = (row: ConsumableStock, typed: string) => has(typed, [row.name, row.category, row.branch]);

export const entryMatches = (entry: ConsumableEntry, typed: string) =>
  has(typed, [
    entry.itemName,
    entry.refNo,
    entry.issuedTo,
    entry.department,
    entry.vendorName,
    entry.billNo,
    entry.poNumber,
  ]);

type Party = Pick<ConsumableEntry, 'issuedTo' | 'department' | 'vendorName' | 'billNo' | 'poNumber'>;

/** Whom it went to, or came from. */
export const partyText = ({ issuedTo, department, vendorName, billNo, poNumber }: Party) =>
  [issuedTo, department, vendorName, billNo && `Bill ${billNo}`, poNumber].filter(Boolean).join(' - ');

const isSameBranch = (one: string, other: string) => one.trim().toUpperCase() === other.trim().toUpperCase();

/** How much of the item the branch has now. */
export const stockAt = (stock: ConsumableStock[], itemId: number, branch: string) =>
  stock
    .filter((row) => row.itemId === itemId && isSameBranch(row.branch, branch))
    .reduce((sum, row) => sum + row.balance, 0);

export const totalValue = (rows: { value: number }[]) => rows.reduce((sum, row) => sum + row.value, 0);

export interface ConsumptionTotal {
  name: string;
  value: number;
  lines: ConsumptionLine[];
}

/** The lines of each department, employee or branch together; the one that used most is on top. */
export function consumptionTotals(lines: ConsumptionLine[]): ConsumptionTotal[] {
  const byName = new Map<string, ConsumptionLine[]>();
  lines.forEach((line) => byName.set(line.group, [...(byName.get(line.group) ?? []), line]));
  return [...byName]
    .map(([name, grouped]) => ({ name, value: totalValue(grouped), lines: grouped }))
    .sort((one, other) => other.value - one.value);
}

export interface Slip {
  key: string;
  refNo: string | null;
  /** what is shown: of a transfer only the lines that went out, as the same come in at the other branch */
  lines: ConsumableEntry[];
  branches: string;
  amount: number;
  /** it came from a purchase order */
  isFromOrder: boolean;
}

/** The entries of each slip together, in the order they came. */
export function slipsOf(entries: ConsumableEntry[]): Slip[] {
  const byKey = new Map<string, ConsumableEntry[]>();
  entries.forEach((entry) => {
    const key = entry.refNo ?? `no. ${entry.id}`;
    byKey.set(key, [...(byKey.get(key) ?? []), entry]);
  });
  return [...byKey].map(([key, all]) => {
    const sent = all.filter((entry) => entry.type === 'TRANSFER_OUT');
    // with a branch chosen only one side of a transfer is there
    const lines = sent.length > 0 ? sent : all;
    const arrived = sent.length > 0 ? all.find((entry) => entry.type === 'TRANSFER_IN') : undefined;
    return {
      key,
      refNo: all[0].refNo,
      lines,
      branches: [lines[0].branch, arrived?.branch].filter(Boolean).join(' to '),
      amount: lines.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0),
      isFromOrder: all.some((entry) => entry.poItemId !== null),
    };
  });
}
