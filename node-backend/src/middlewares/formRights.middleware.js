import { effective } from '../utils/common/moduleCatalog.js';
import { loadPerms } from './permissions.middleware.js';

const isAllowed = (rights, action) => {
  if (action === 'view') return !!rights.canView;
  if (action === 'create') return !!(rights.canCreate || rights.canEdit);
  if (action === 'delete') return !!rights.canDelete;
  return !!rights.canEdit;
};

/**
 * The right of one screen (form), on top of checkModulePermissions, which looks at the whole module: there a user who
 * may edit any one Settings screen passes for all of them. A user with no rights saved may only look - the module
 * check has already refused his changes.
 */
export function requireFormRight(formKey, action) {
  return async (req, res, next) => {
    try {
      if (String(req.user?.role || '').toLowerCase() === 'admin') return next();
      const perms = await loadPerms(req.user?.id);
      if (perms ? isAllowed(effective(perms, formKey), action) : action === 'view') return next();
      const error = `No permission: ${formKey} (${action}). Ask the admin to grant it in User Management.`;
      return res.status(403).json({ success: false, error, module: formKey, action });
    } catch (error) {
      console.warn('[Permissions] check failed, refusing:', error.message);
      return res.status(503).json({ success: false, error: 'Could not check your rights just now - try again.' });
    }
  };
}
