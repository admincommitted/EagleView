import { ForbiddenError } from '../../../core/http/index.js';
import { loadPerms } from '../../../middlewares/permissions.middleware.js';
import { effective } from '../../../utils/common/moduleCatalog.js';

const RIGHT_NAMES = { import: 'Bill of Entry (Import)', export: 'Shipping Bill (Export)' };

/** The view / edit rights of a user on the Import or Export jobs ('import' / 'export', any case). */
export async function jobRightsOf(user, moduleName) {
  const currentUser = user || {};
  if (String(currentUser.role || '').toLowerCase() === 'admin') return { view: true, edit: true };
  let permissions = null;
  try {
    permissions = await loadPerms(currentUser.id);
  } catch {
    permissions = {};
  }
  // no rights saved yet = unrestricted, as everywhere in EagleView
  if (!permissions) return { view: true, edit: true };
  const right = effective(permissions, RIGHT_NAMES[String(moduleName || '').toLowerCase()]) || {};
  return { view: !!right.canView, edit: !!(right.canEdit || right.canCreate) };
}

/** 403 when the user may not view (need 'view') or change (need 'edit') the jobs of that module. */
export async function checkJobRight(user, moduleName, need, bodyOf = (message) => ({ success: false, message })) {
  const rightName = RIGHT_NAMES[String(moduleName || '').toLowerCase()];
  // other modules have no job right of their own
  if (!rightName) return;
  const rights = await jobRightsOf(user, moduleName);
  if (rights.view && (need !== 'edit' || rights.edit)) return;
  const message = `No ${need} right for ${rightName} - ask the admin (User Management)`;
  throw new ForbiddenError(message, { body: bodyOf(message) });
}
