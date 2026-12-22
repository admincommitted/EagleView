// Who gets a bell alert that EagleView sends by itself (validity dates, new customs notifications), and the log that
// keeps an alert from being sent twice.
import { AssetAlertLog, User } from '../../models/index.js';
import { loadPerms } from '../../middlewares/permissions.middleware.js';
import { GROUPS, effective } from './moduleCatalog.js';
import { sendSystemAlert } from './notificationHelper.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const modulesOfGroup = (name) => (GROUPS.find((group) => group.name === name)?.modules || []).map((module) => module.key);

// a group is everyone who may open one of these modules (User Management); ADMIN and ALL are handled on their own
const GROUP_MODULES = {
  EXPORT: ['Shipping Bill (Export)'],
  IMPORT: ['Bill of Entry (Import)'],
  ACCOUNTS: modulesOfGroup('Accounts'),
};

export const todayIst = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);

const isActiveUser = (user) => ['', 'active'].includes(String(user.status ?? '').trim().toLowerCase());
const isAdmin = (user) => String(user.role || '').trim().toLowerCase() === 'admin';

/** Every user who can log in, for the "who is told" box. */
export async function activeUsers() {
  const users = await User.findAll({ attributes: ['id', 'username', 'email', 'fullName', 'department', 'role', 'status'], raw: true });
  return users.filter(isActiveUser);
}

async function isInGroup(user, group) {
  if (group === 'ALL') return true;
  if (group === 'ADMIN') return isAdmin(user);
  if (isAdmin(user)) return false; // an admin may open everything: he is told when ADMIN is ticked
  const perms = await loadPerms(user.id);
  // no rights saved = a user from before rights were given, who may open every module
  return !perms || (GROUP_MODULES[group] || []).some((moduleKey) => effective(perms, moduleKey).canView);
}

/** The users of the ticked groups and the ones picked by name, each once. */
export async function audienceOf({ groups = [], userIds = [] }) {
  const picked = new Set(userIds.map(Number));
  const audience = [];
  for (const user of await activeUsers()) {
    let told = picked.has(Number(user.id));
    for (const group of groups) told = told || (await isInGroup(user, group));
    if (told) audience.push(user);
  }
  return audience;
}

let logReady = null;
const readyLog = () => {
  logReady = logReady || AssetAlertLog.sync().catch((error) => { logReady = null; throw error; });
  return logReady;
};

/** True for the first who asks with this key, false for everyone after: two servers on one database send it once. */
export async function claimAlert(alertKey) {
  await readyLog();
  try {
    const [, isNew] = await AssetAlertLog.findOrCreate({ where: { alertKey }, defaults: { alertKey, sentOn: todayIst() } });
    return isNew;
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') return false;
    throw error;
  }
}

/** Gives the key back when the alert could not be sent, so that it is tried again. */
export const releaseAlert = (alertKey) => AssetAlertLog.destroy({ where: { alertKey } });

/** One bell alert for each user. linkOf(user) gives the page a click opens (or null). Returns how many were saved. */
export async function ringBell(app, users, { title, message, type, sentBy, linkOf = () => null }) {
  let rung = 0;
  for (const user of users) {
    if (await sendSystemAlert(app, user.id, title, message, type, { sentBy, link: linkOf(user) })) rung += 1;
  }
  return rung;
}
