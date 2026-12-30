import type { AppIconName } from './appIcons';
import type { Tone } from './tones';
import { ANY } from './assets';

// The same values as the web's Consumable Stock (frontend/src/pages/ConsumableParts).

export type EntryType = 'IN' | 'ISSUE' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'ADJUST_PLUS' | 'ADJUST_MINUS';
export type ConsumptionGroup = 'department' | 'employee' | 'branch' | 'item';
export type SlipKind = 'in' | 'issue' | 'transfer' | 'adjust';

const UNITS = ['PCS', 'BOX', 'PKT', 'RIM', 'KG', 'LTR', 'BOTTLE', 'ROLL', 'SET', 'DOZEN'];

/** An item may have another unit from before. */
export const unitOptions = (current: string) =>
  (UNITS.includes(current) ? UNITS : [current, ...UNITS]).map((unit) => ({ value: unit, label: unit }));

export const ENTRY_TEXT: Record<EntryType, string> = {
  IN: 'Stock in',
  ISSUE: 'Issued',
  TRANSFER_OUT: 'Transfer out',
  TRANSFER_IN: 'Transfer in',
  ADJUST_PLUS: 'Count +',
  ADJUST_MINUS: 'Count -',
};

export const ENTRY_FILTERS = [
  { value: ANY, label: 'All' },
  { value: 'IN', label: 'Stock in' },
  { value: 'ISSUE', label: 'Issued' },
  { value: 'TRANSFER', label: 'Transfer' },
  { value: 'ADJUST', label: 'Physical count' },
];

export const CONSUMPTION_FILTERS: { value: ConsumptionGroup; label: string }[] = [
  { value: 'department', label: 'Department' },
  { value: 'employee', label: 'Employee' },
  { value: 'branch', label: 'Branch' },
  { value: 'item', label: 'Item' },
];

interface Slip {
  /** the end of its address on the server */
  path: string;
  /** on its button at the start page */
  label: string;
  title: string;
  hint: string;
  icon: AppIconName;
  tone: Tone;
}

export const SLIPS: Record<SlipKind, Slip> = {
  in: {
    path: 'stock-in',
    label: 'Stock In',
    title: 'Stock In',
    hint: 'Stock bought on a bill, or the opening stock.',
    icon: 'stockIn',
    tone: 'green',
  },
  issue: {
    path: 'issue',
    label: 'Issue',
    title: 'Issue Stock',
    hint: 'Given to an employee or a department.',
    icon: 'issue',
    tone: 'blue',
  },
  transfer: {
    path: 'transfer',
    label: 'Transfer',
    title: 'Transfer Stock',
    hint: 'Out at one branch, in at the other.',
    icon: 'truck',
    tone: 'purple',
  },
  adjust: {
    path: 'adjust',
    label: 'Count',
    title: 'Physical Count',
    hint: 'Type what you counted; the difference is saved with the reason.',
    icon: 'count',
    tone: 'orange',
  },
};

export const SLIP_KINDS: SlipKind[] = ['in', 'issue', 'transfer', 'adjust'];
