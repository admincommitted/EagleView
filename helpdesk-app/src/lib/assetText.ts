import { ANY, UNDER_REPAIR, type AssetStatus } from '@/constants/assets';
import type { Asset, AssetDetails, AssetDraft, CategoryField, InwardLine } from '@/types/asset';
import type { PoItem, PurchaseOrder } from '@/types/purchase';
import { todayIso } from './dates';
import { dayOf } from './ticketText';

const clean = (value: string | null | undefined) => (value ?? '').trim();
const isSame = (one: string | null, other: string) => clean(one).toUpperCase() === other.toUpperCase();

export const tagOf = (asset: Pick<Asset, 'id' | 'assetTag'>) => asset.assetTag || `No. ${asset.id}`;
export const isInUse = (asset: Asset) => asset.status !== 'DISCARDED';
export const dayText = (day: string | null | undefined) => (day ? dayOf(day) : null);
/** the day it came in; an older asset without one: the day it was made */
export const inwardDayOf = (asset: Asset) => (asset.inwardDate || asset.createdAt).slice(0, 10);

export function detailsOf(asset: Asset): AssetDetails {
  if (typeof asset.details !== 'string') return asset.details ?? {};
  try {
    return (JSON.parse(asset.details) as AssetDetails | null) ?? {};
  } catch {
    return {};
  }
}

/** The boxes that say most about an asset in a list. */
const KEY_BOXES = [
  'registrationNo',
  'ipAddress',
  'imei1',
  'capacityKva',
  'capacity',
  'tonnage',
  'extensionNo',
  'productName',
  'ram',
];

export function keyDetailText(asset: Asset) {
  const details = detailsOf(asset);
  return KEY_BOXES.map((key) => details[key])
    .filter(Boolean)
    .slice(0, 2)
    .join('  |  ');
}

export const holderText = (asset: Pick<Asset, 'assignedTo' | 'assignedDepartment'>) =>
  [asset.assignedTo, asset.assignedDepartment].filter(Boolean).join(' - ');

export interface AssetFilters {
  search: string;
  status: string;
  category: string;
  department: string;
  branch: string;
  from: string;
  to: string;
}

export const NO_ASSET_FILTERS: AssetFilters = {
  search: '',
  status: ANY,
  category: ANY,
  department: ANY,
  branch: ANY,
  from: '',
  to: '',
};

function hasStatus(asset: Asset, status: string) {
  if (status === ANY) return isInUse(asset);
  return status === UNDER_REPAIR ? Boolean(asset.repair) : asset.status === (status as AssetStatus);
}

export function filterAssets(assets: Asset[], filters: AssetFilters) {
  const typed = filters.search.trim().toLowerCase();
  return assets.filter((asset) => {
    const day = inwardDayOf(asset);
    return (
      hasStatus(asset, filters.status) &&
      (filters.category === ANY || isSame(asset.category, filters.category)) &&
      (filters.department === ANY || isSame(asset.assignedDepartment, filters.department)) &&
      (filters.branch === ANY || isSame(asset.branch, filters.branch)) &&
      (!filters.from || day >= filters.from) &&
      (!filters.to || day <= filters.to) &&
      assetMatches(asset, typed)
    );
  });
}

export function assetMatches(asset: Asset, typed: string) {
  if (!typed) return true;
  return [
    asset.assetTag,
    asset.assetName,
    asset.assignedTo,
    asset.assignedDepartment,
    asset.description,
    asset.brand,
    asset.model,
    asset.serialNo,
    asset.location,
    asset.branch,
    asset.category,
    ...Object.values(detailsOf(asset)),
  ].some((value) =>
    String(value ?? '')
      .toLowerCase()
      .includes(typed),
  );
}

/** The names found on the assets, each once whatever its capitals, for a filter. */
export function namesOn(assets: Asset[], field: 'category' | 'assignedDepartment' | 'branch') {
  const names = new Map<string, string>();
  assets.forEach((asset) => {
    const name = clean(asset[field]);
    if (name && !names.has(name.toUpperCase())) names.set(name.toUpperCase(), name);
  });
  return [...names.values()].sort((one, other) => one.localeCompare(other));
}

const unitsInStock = (item: PoItem, order: PurchaseOrder, assets: Asset[]) =>
  assets.filter((asset) =>
    asset.poItemId
      ? asset.poItemId === item.id
      : // made before units were counted: the same item name on the same PO
        asset.sourcePurchaseId === order.id && asset.assetName === item.itemName,
  ).length;

/** The lines of approved POs with units still to come: 10 ordered and 1 in stock = 9. */
export const inwardLines = (orders: PurchaseOrder[], assets: Asset[]): InwardLine[] =>
  orders
    .flatMap((order) =>
      order.items.map((item) => {
        const units = Math.max(1, Math.round(Number(item.quantity) || 1));
        const inStock = Math.min(units, unitsInStock(item, order, assets));
        return { item, order, units, inStock, toReceive: item.isReceived ? units - inStock : units };
      }),
    )
    // STOCK: the line went into consumable stock
    .filter((line) => line.toReceive > 0 && line.item.receivedAs !== 'STOCK');

export interface Holding {
  /** the name in capitals, as the same name is typed in different ways */
  key: string;
  name: string;
  userId: number | null;
  departments: string;
  assets: Asset[];
  value: number;
}

/** Who holds what: a line for each name with the assets given to it. */
export function holdingsOf(assets: Asset[]): Holding[] {
  const byName = new Map<string, Asset[]>();
  assets
    .filter((asset) => asset.status === 'ASSIGNED' && clean(asset.assignedTo))
    .forEach((asset) => {
      const key = clean(asset.assignedTo).toUpperCase();
      byName.set(key, [...(byName.get(key) ?? []), asset]);
    });
  return [...byName]
    .map(([key, held]) => ({
      key,
      name: clean(held[0].assignedTo),
      userId: held.find((asset) => asset.assignedUserId)?.assignedUserId ?? null,
      departments: namesOn(held, 'assignedDepartment').join(', '),
      assets: held,
      value: held.reduce((sum, asset) => sum + (Number(asset.purchaseValue) || 0), 0),
    }))
    .sort((one, other) => one.name.localeCompare(other.name));
}

/** All the assets in use of the same PO; only the asset itself when it came without one. */
export const samePoAssets = (asset: Asset, assets: Asset[]) =>
  asset.sourcePurchaseId
    ? assets.filter((one) => one.id === asset.id || (isInUse(one) && one.sourcePurchaseId === asset.sourcePurchaseId))
    : [asset];

export const isLate = (repair: { status: string; expectedDate: string | null }) =>
  repair.status === 'OPEN' && repair.expectedDate !== null && repair.expectedDate < todayIso();

/** Only digits and one dot, as the web's amount boxes. */
export const amountText = (text: string) => text.replace(/[^\d.]/g, '').replace(/^(\d*\.\d*).*$/, '$1');

const NEW_ASSET: AssetDraft = {
  categoryId: '',
  assetName: '',
  assetTag: '',
  brand: '',
  model: '',
  serialNo: '',
  branch: '',
  location: '',
  quantity: '1',
  purchaseValue: '',
  inwardDate: '',
  warrantyExpiryDate: '',
  vendorName: '',
  billNo: '',
  ownership: 'OWN',
  rentVendor: '',
  rentAmount: '',
  rentTill: '',
  description: '',
  details: {},
};

export function assetDraftOf(asset?: Asset): AssetDraft {
  if (!asset) return { ...NEW_ASSET, inwardDate: todayIso() };
  const textOf = (value: string | number | null) => String(value ?? '');
  return {
    categoryId: textOf(asset.categoryId),
    assetName: asset.assetName,
    assetTag: textOf(asset.assetTag),
    brand: textOf(asset.brand),
    model: textOf(asset.model),
    serialNo: textOf(asset.serialNo),
    branch: textOf(asset.branch),
    location: textOf(asset.location),
    quantity: textOf(asset.quantity ?? 1),
    purchaseValue: textOf(asset.purchaseValue),
    inwardDate: textOf(asset.inwardDate),
    warrantyExpiryDate: textOf(asset.warrantyExpiryDate),
    vendorName: textOf(asset.vendorName),
    billNo: textOf(asset.billNo),
    ownership: asset.ownership ?? 'OWN',
    rentVendor: textOf(asset.rentVendor),
    rentAmount: textOf(asset.rentAmount),
    rentTill: textOf(asset.rentTill),
    description: textOf(asset.description),
    details: detailsOf(asset),
  };
}

export const boxText = (field: CategoryField, value: string) => (field.type === 'date' ? dayOf(value) : value);

/** An asset out for repair keeps its own status, but is shown as under repair. */
export const shownStatusOf = ({ status, repair }: Pick<Asset, 'status' | 'repair'>) => (repair ? UNDER_REPAIR : status);
