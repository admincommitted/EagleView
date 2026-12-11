// At every start: the users who have no rights saved in User Management. Such a user may do everything a non-admin
// can (the rule from before User Management had rights), which is easy to overlook. The log names them, so their
// rights can be saved and STRICT_PERMISSIONS=true set in .env (then "none saved" means "nothing").
import { Op } from 'sequelize';
import { User, UserPermission } from '../models/index.js';
import { strictPermissions } from '../middlewares/permissions.middleware.js';

const NOT_WORKING_STATUSES = ['inactive', 'locked', 'blocked', 'disabled', 'deleted'];
const NAMES_SHOWN = 30;

/** [{ id, username, email, role }] of the non-admin users that can log in and have no rights saved. */
export async function usersWithoutRights() {
  const withRights = new Set((await UserPermission.findAll({ attributes: ['userId'] })).map((row) => row.userId));
  const users = await User.findAll({
    where: { role: { [Op.or]: [{ [Op.ne]: 'admin' }, { [Op.is]: null }] } },
    attributes: ['id', 'username', 'email', 'role', 'status'],
  });
  return users
    .filter((user) => !withRights.has(user.id))
    .filter((user) => String(user.role || '').toLowerCase() !== 'admin')
    .filter((user) => !NOT_WORKING_STATUSES.includes(String(user.status || 'active').toLowerCase()))
    .map((user) => ({ id: user.id, username: user.username, email: user.email, role: user.role }));
}

export async function logUsersWithoutRights() {
  try {
    const users = await usersWithoutRights();
    if (users.length === 0) {
      console.log(
        `[Permissions] every user has rights saved. STRICT_PERMISSIONS is ${strictPermissions() ? 'on' : 'off'}.`,
      );
      return;
    }
    const names = users
      .slice(0, NAMES_SHOWN)
      .map((user) => user.username || user.email || `#${user.id}`)
      .join(', ');
    const more = users.length > NAMES_SHOWN ? ` ... and ${users.length - NAMES_SHOWN} more` : '';
    if (strictPermissions()) {
      console.warn(
        `[Permissions] ${users.length} user(s) have no rights saved and can do NOTHING (STRICT_PERMISSIONS is on): ${names}${more}`,
      );
    } else {
      console.warn(
        `[Permissions] ${users.length} user(s) have NO rights saved and may do everything a non-admin can: ${names}${more}.` +
          ' Save their rights in User Management, then set STRICT_PERMISSIONS=true in .env.',
      );
    }
  } catch (error) {
    console.warn('[Permissions] could not list the users without rights:', error.message);
  }
}
