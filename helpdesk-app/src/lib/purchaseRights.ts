import type { ModuleRight } from '@/types/purchase';

export interface Actions {
  see: boolean;
  add: boolean;
  edit: boolean;
  remove: boolean;
}

export interface PurchaseRights {
  /** `decide` = approve, reject or hold */
  orders: Actions & { decide: boolean };
  vendors: Actions;
  assets: Actions;
  consumables: Actions;
}

const ORDER_SCREEN = 'Purchase Orders';
const VENDOR_SCREEN = 'Vendor Master';
const ASSET_MODULE = 'Asset & Stock';
const CONSUMABLE_MODULE = 'Consumable Stock';
/** The server checks every call to /api/po, vendors included, against this module and its screens. */
const PURCHASE_MODULES = ['Purchase Management', ORDER_SCREEN, 'PO Approval'];

const NOTHING: Actions = { see: false, add: false, edit: false, remove: false };
const EVERYTHING: Actions = { see: true, add: true, edit: true, remove: true };

export const NO_PURCHASE_RIGHTS: PurchaseRights = {
  orders: { ...NOTHING, decide: false },
  vendors: NOTHING,
  assets: NOTHING,
  consumables: NOTHING,
};

/**
 * The rights of User Management as the web and the server read them: a page opens by the right to its screen, what can
 * be done there goes by the Purchase module. `permissions` is null when nothing is restricted.
 */
export function purchaseRightsOf(userRole: string, permissions: ModuleRight[] | null): PurchaseRights {
  const role = userRole.toLowerCase();
  if (role === 'admin') {
    return {
      orders: { ...EVERYTHING, decide: true },
      vendors: EVERYTHING,
      assets: EVERYTHING,
      consumables: EVERYTHING,
    };
  }

  const rowOf = (name: string) => permissions?.find((row) => row.moduleName === name);
  const allowed = actionsIn(permissions, PURCHASE_MODULES);

  const seesOrders = !permissions || Boolean((rowOf(ORDER_SCREEN) ?? rowOf(PURCHASE_MODULES[0]))?.canView);
  const seesVendors = allowed.see && (!permissions || Boolean(rowOf(VENDOR_SCREEN)?.canView));
  // a director reads and decides every PO whatever the rights say, and does not make any
  const orders =
    role === 'director'
      ? { ...NOTHING, see: true, decide: true }
      : { ...(seesOrders ? allowed : NOTHING), decide: false };
  return {
    orders,
    vendors: seesVendors ? allowed : NOTHING,
    assets: actionsIn(permissions, [ASSET_MODULE]),
    consumables: actionsIn(permissions, [CONSUMABLE_MODULE]),
  };
}

/** What the rows of these modules allow together. The server takes the Edit right for adding too. */
function actionsIn(permissions: ModuleRight[] | null, modules: string[]): Actions {
  if (!permissions) return EVERYTHING;
  const rows = permissions.filter((row) => modules.includes(row.moduleName));
  return {
    see: rows.some((row) => row.canView),
    add: rows.some((row) => row.canCreate || row.canEdit),
    edit: rows.some((row) => row.canEdit),
    remove: rows.some((row) => row.canDelete),
  };
}
