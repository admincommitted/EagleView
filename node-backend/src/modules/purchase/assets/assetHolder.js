// Who holds an asset is a user of EagleView, chosen from the user list - not a name typed by hand - so that the
// user sees his own assets (Help Desk > My Assets) and a name is never spelt two ways. The asset keeps the user's id
// (assignedUserId) and, beside it, his name as it was that day (assignedTo), which the lists and the slips print.
import { Op } from 'sequelize';
import { Asset, User } from '../../../models/index.js';
import { activeUsers } from '../../../utils/common/alertAudience.js';
import { badRequest, text } from './assetCommon.js';
import { holderNameOf, userForName } from './assetHolderNames.js';
import { PERSON_ATTRIBUTES, personCard } from '../helpdesk/helpdeskDetails.js';

/**
 * The users an asset can be given to: everyone who can log in, by name - each with where he sits and how to reach
 * him (designation, branch, seat, mobile, mail), which By Employee shows above his assets.
 */
export async function employees() {
  const users = await activeUsers();
  const rows = users.length
    ? await User.findAll({ where: { id: users.map((user) => user.id) }, attributes: PERSON_ATTRIBUTES, raw: true })
    : [];
  const cards = new Map(rows.map((row) => [Number(row.id), personCard(row)]));
  return users
    .map((user) => ({
      ...cards.get(Number(user.id)),
      id: user.id,
      name: holderNameOf(user),
      department: user.department || '',
    }))
    .filter((user) => user.name)
    .sort((one, other) => one.name.localeCompare(other.name));
}

/**
 * The holder a form asks for, as { assignedUserId, assignedTo }. The form sends the user picked from the list
 * (assignedUserId). A name alone - an older screen, a slip typed elsewhere - is taken only when it is exactly one
 * user's name; any other name is refused, so no asset is given to someone who is not in the user list.
 */
export async function holderOf(body) {
  const userId = parseInt(body && body.assignedUserId, 10) || 0;
  const typed = text(body && body.assignedTo);
  if (!userId && !typed) return { assignedUserId: null, assignedTo: null };
  const users = await activeUsers();
  const user = userId ? users.find((one) => Number(one.id) === userId) : userForName(typed, users);
  if (!user) {
    throw badRequest(
      userId ? 'That user was not found - choose the employee from the list' : `"${typed}" is not in the user list - choose the employee from the list`,
    );
  }
  return { assignedUserId: user.id, assignedTo: holderNameOf(user) };
}

/** The user id for a name that could not be picked from a list (an Excel import, an old edit); null when unsure. */
export async function userIdForName(name, users) {
  const user = userForName(name, users || (await activeUsers()));
  return user ? user.id : null;
}

/**
 * Puts the user on the assets that were given out before names came from the user list: an asset whose written
 * name is exactly one user's name gets that user. The names nobody answers to are listed, for the admin to give
 * those assets again from the list. Nothing else of an asset is changed.
 */
export async function linkOldHolders() {
  const users = await activeUsers();
  const assets = await Asset.findAll({
    where: { assignedUserId: null, assignedTo: { [Op.ne]: null }, status: { [Op.ne]: 'DISCARDED' } },
    attributes: ['id', 'assignedTo', 'assignedUserId'],
  });
  let linked = 0;
  const notFound = new Map();
  for (const asset of assets) {
    const name = text(asset.assignedTo);
    if (!name) continue;
    const user = userForName(name, users);
    if (user) {
      await asset.update({ assignedUserId: user.id });
      linked += 1;
    } else {
      notFound.set(name.toUpperCase(), (notFound.get(name.toUpperCase()) || 0) + 1);
    }
  }
  return {
    linked,
    notFound: [...notFound].map(([name, count]) => ({ name, assets: count })).sort((one, other) => one.name.localeCompare(other.name)),
  };
}
