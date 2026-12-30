// The same values as the web's Asset & Stock (frontend/src/pages/PurchaseParts/assetStock.js and the tabs beside it).

import type { Tone } from './tones';

export type AssetStatus = 'IN_STOCK' | 'ASSIGNED' | 'DISCARDED';
export type Ownership = 'OWN' | 'RENT' | 'LEASE';
export type CategoryFieldType = 'text' | 'number' | 'date' | 'select' | 'yesno';
export type ContractType = 'AMC' | 'WARRANTY' | 'INSURANCE' | 'RENT' | 'LEASE' | 'OTHER';
export type HistoryAction =
  'INWARD' | 'ASSIGN' | 'TRANSFER' | 'RETURN' | 'DISCARD' | 'MOVE' | 'REPAIR_OUT' | 'REPAIR_BACK';

export const ANY = 'ALL';
export const UNDER_REPAIR = 'UNDER_REPAIR';

interface Option<Value extends string = string> {
  value: Value;
  label: string;
}

export const ASSET_STATUSES: Option<AssetStatus | typeof UNDER_REPAIR>[] = [
  { value: 'IN_STOCK', label: 'In stock' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: UNDER_REPAIR, label: 'Under repair' },
  { value: 'DISCARDED', label: 'Discarded' },
];

export const ASSET_STATUS_FILTERS: Option[] = [{ value: ANY, label: 'All' }, ...ASSET_STATUSES];

/** The colour of each asset status, on its card and its number. */
export const ASSET_TONE: Record<AssetStatus | typeof UNDER_REPAIR, Tone> = {
  IN_STOCK: 'green',
  ASSIGNED: 'blue',
  UNDER_REPAIR: 'orange',
  DISCARDED: 'red',
};

export const OWNERSHIP_OPTIONS: Option<Ownership>[] = [
  { value: 'OWN', label: 'Own' },
  { value: 'RENT', label: 'Rent' },
  { value: 'LEASE', label: 'Lease' },
];

export const REPAIR_FILTERS: Option[] = [
  { value: 'OPEN', label: 'With vendor' },
  { value: 'CLOSED', label: 'Back' },
  { value: ANY, label: 'All' },
];

export const CONTRACT_TYPES: Option<ContractType>[] = [
  { value: 'AMC', label: 'AMC' },
  { value: 'WARRANTY', label: 'Extended Warranty' },
  { value: 'INSURANCE', label: 'Insurance' },
  { value: 'RENT', label: 'Rent' },
  { value: 'LEASE', label: 'Lease' },
  { value: 'OTHER', label: 'Other' },
];

export const CONTRACT_FILTERS: Option[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: ANY, label: 'All' },
];

export const RENEWAL_FILTERS: Option[] = [
  { value: '30', label: '30 days' },
  { value: '60', label: '60 days' },
  { value: '90', label: '90 days' },
  { value: '180', label: '180 days' },
  { value: '365', label: '1 year' },
];

export const HISTORY_ACTION_TEXT: Record<HistoryAction, string> = {
  INWARD: 'Received',
  ASSIGN: 'Assigned',
  TRANSFER: 'Transferred',
  RETURN: 'Returned',
  DISCARD: 'Discarded',
  MOVE: 'Moved branch',
  REPAIR_OUT: 'Sent for repair',
  REPAIR_BACK: 'Back from repair',
};

export const HISTORY_FILTERS: Option[] = [
  { value: ANY, label: 'All' },
  ...Object.entries(HISTORY_ACTION_TEXT).map(([value, label]) => ({ value, label })),
];

export const CATEGORY_GROUPS = ['IT', 'Vehicle', 'Electrical', 'Machine', 'Furniture', 'Software', 'Other'];

export const TRACK_BY_OPTIONS: Option<'UNIT' | 'COUNT'>[] = [
  { value: 'UNIT', label: 'A code per piece' },
  { value: 'COUNT', label: 'Count per place' },
];

export const FIELD_TYPE_OPTIONS: Option<CategoryFieldType>[] = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'List of choices' },
  { value: 'yesno', label: 'Yes / No' },
];
