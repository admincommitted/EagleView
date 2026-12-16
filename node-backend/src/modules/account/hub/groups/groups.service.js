import { runSql, selectRows, selectRowsOrEmpty } from '../shared/hubQuery.service.js';
import { nowIso, round2, todayIso } from '../shared/hubFormat.service.js';
import { loadGroupTree } from '../shared/groupTree.service.js';
import { NO_MOVEMENT, ledgerMovements, signedOpening } from '../shared/ledgerMovements.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { addColumnIfMissing } from '../../../../utils/db/sqlServer.js';
import { GROUP_TICKS, groupDetailsOf, inTreeOrder, orderOfNewGroup } from './groupRules.js';

// what the Node Details window keeps besides the name and the group type; added the first time the screen is used
const DETAIL_COLUMNS = {
  subType: 'NVARCHAR(40)',
  sortOrder: 'INT',
  ...Object.fromEntries(GROUP_TICKS.map((key) => [key, 'TINYINT'])),
};
const DETAIL_KEYS = Object.keys(DETAIL_COLUMNS);
let detailColumnsReady = false;

async function ensureDetailColumns() {
  if (detailColumnsReady) return;
  for (const [column, type] of Object.entries(DETAIL_COLUMNS)) await addColumnIfMissing('AccountGroups', column, type);
  detailColumnsReady = true;
}

// the screen's own words reach it as they are (answered as 400)
const detailsOrBadRequest = (body, parent, current) => {
  try {
    return groupDetailsOf(body, parent, current);
  } catch (error) {
    throw badRequest(error.message);
  }
};

/** Closing balance and number of ledgers posted directly under each group. */
async function balancesByGroup() {
  const ledgers = await selectRows('SELECT id, groupId, openingBalance, balanceType FROM AccountLedgers');
  const movements = await ledgerMovements(null, todayIso());
  const ownBalance = new Map();
  const ledgerCount = new Map();
  for (const ledger of ledgers) {
    const movement = movements.get(ledger.id) || NO_MOVEMENT;
    ownBalance.set(
      ledger.groupId,
      round2((ownBalance.get(ledger.groupId) || 0) + signedOpening(ledger) + movement.dr - movement.cr),
    );
    ledgerCount.set(ledger.groupId, (ledgerCount.get(ledger.groupId) || 0) + 1);
  }
  return { ownBalance, ledgerCount };
}

/** Groups with parent, nature, number of sub-groups / ledgers and the closing balance of the whole branch. */
export async function listGroupTree() {
  await ensureDetailColumns();
  const { groups, descendants } = await loadGroupTree();
  const { ownBalance, ledgerCount } = await balancesByGroup();
  const detailRows = await selectRowsOrEmpty(`SELECT id, isBuiltIn, ${DETAIL_KEYS.join(', ')} FROM AccountGroups`);
  const details = new Map(detailRows.map((group) => [group.id, group]));
  return groups
    .map((group) => {
      let balance = 0;
      let ledgers = 0;
      descendants([group.id]).forEach((id) => {
        balance += ownBalance.get(id) || 0;
        ledgers += ledgerCount.get(id) || 0;
      });
      return {
        ...group,
        ...Object.fromEntries(DETAIL_KEYS.map((key) => [key, (details.get(group.id) || {})[key] ?? null])),
        isBuiltIn: !!(details.get(group.id) || {}).isBuiltIn,
        subGroups: groups.filter((child) => child.parentId === group.id).length,
        ownLedgers: ledgerCount.get(group.id) || 0,
        ledgers,
        balance: round2(balance),
      };
    })
    .sort(inTreeOrder);
}

/**
 * The places of the groups under one parent (a top group when there is none). Groups saved before places were kept
 * get theirs written down first, in the order the tree shows them, so that "at the end" really is after all of them.
 */
async function siblingPlaces(parentId, exceptId = 0) {
  const siblings = await selectRows(
    parentId
      ? 'SELECT id, name, sortOrder FROM AccountGroups WHERE parentId = ? AND id <> ?'
      : 'SELECT id, name, sortOrder FROM AccountGroups WHERE parentId IS NULL AND id <> ?',
    parentId ? [parentId, exceptId] : [exceptId],
  );
  siblings.sort(inTreeOrder);
  for (const [place, sibling] of siblings.entries()) {
    if (sibling.sortOrder !== place)
      await runSql('UPDATE AccountGroups SET sortOrder = ? WHERE id = ?', [place, sibling.id]);
  }
  return siblings.map((sibling, place) => place);
}

const groupById = async (id) => (await selectRows('SELECT * FROM AccountGroups WHERE id = ?', [id]))[0];

export async function createGroup(body) {
  await ensureDetailColumns();
  const parentId = body.parentId ? Number(body.parentId) : null;
  const parent = parentId ? await groupById(parentId) : null;
  if (parentId && !parent) throw badRequest('Under group not found');
  const details = detailsOrBadRequest(body, parent);
  if ((await selectRows('SELECT id FROM AccountGroups WHERE lower(trim(name)) = lower(?)', [details.name])).length)
    throw badRequest('A group with this name already exists');
  const sortOrder = orderOfNewGroup(body.addOrder, await siblingPlaces(parentId));
  const stamp = nowIso();
  await runSql(
    `INSERT INTO AccountGroups (name, parentId, nature, isBuiltIn, subType, sortOrder, ${GROUP_TICKS.join(', ')}, createdAt, updatedAt) VALUES (?,?,?,0,?,?,${GROUP_TICKS.map(() => '?').join(',')},?,?)`,
    [
      details.name,
      parentId,
      details.nature,
      details.subType,
      sortOrder,
      ...GROUP_TICKS.map((key) => details[key]),
      stamp,
      stamp,
    ],
  );
  return (await selectRows('SELECT * FROM AccountGroups WHERE name = ?', [details.name]))[0];
}

// a group under another one takes its parent's group type and sub type, and its own sub-groups follow
export async function updateGroup(id, body) {
  await ensureDetailColumns();
  const group = await groupById(id);
  if (!group) throw notFound('Group not found');
  // a request that does not say where the group stands (a rename, a tick) leaves it where it is
  const parentId = body.parentId === undefined ? group.parentId || null : body.parentId ? Number(body.parentId) : null;
  const { descendants } = await loadGroupTree();
  if (parentId && descendants([id]).has(parentId)) throw badRequest('Cannot move a node to a sub node.');
  const parent = parentId ? await groupById(parentId) : null;
  if (parentId && !parent) throw badRequest('Under group not found');
  const details = detailsOrBadRequest(body, parent, group);
  if (
    (
      await selectRows('SELECT id FROM AccountGroups WHERE lower(trim(name)) = lower(?) AND id <> ?', [
        details.name,
        id,
      ])
    ).length
  )
    throw badRequest('A group with this name already exists');
  const moved = (parentId || null) !== (group.parentId || null);
  if (group.isBuiltIn && moved) throw badRequest('A built-in group cannot be moved');
  let { sortOrder } = group;
  if (moved) {
    // a moved group goes to the end of its new parent's groups
    sortOrder = orderOfNewGroup('end', await siblingPlaces(parentId, id));
  }
  await runSql(
    `UPDATE AccountGroups SET name = ?, parentId = ?, nature = ?, subType = ?, sortOrder = ?, ${GROUP_TICKS.map((key) => key + ' = ?').join(', ')}, updatedAt = ? WHERE id = ?`,
    [
      details.name,
      parentId,
      details.nature,
      details.subType,
      sortOrder ?? null,
      ...GROUP_TICKS.map((key) => details[key]),
      nowIso(),
      id,
    ],
  );
  const subGroupIds = [...descendants([id])].filter((groupId) => groupId !== id);
  if (subGroupIds.length)
    await runSql(`UPDATE AccountGroups SET nature = ?, subType = ? WHERE id IN (${subGroupIds.join(',')})`, [
      details.nature,
      details.subType,
    ]);
}

/** "Save" under the tree: every group gets its place as the tree shows it now (the ids come top to bottom). */
export async function saveGroupOrder(body) {
  await ensureDetailColumns();
  const ids = (Array.isArray(body && body.ids) ? body.ids : [])
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  if (!ids.length) throw badRequest('Nothing to save');
  for (const [place, id] of ids.entries())
    await runSql('UPDATE AccountGroups SET sortOrder = ? WHERE id = ?', [place, id]);
  return ids.length;
}

export async function deleteGroup(id) {
  const group = await groupById(id);
  if (!group) throw notFound('Group not found');
  if (group.isBuiltIn) throw badRequest('Built-in groups cannot be deleted');
  if ((await selectRows('SELECT count(*) n FROM AccountGroups WHERE parentId = ?', [id]))[0].n)
    throw badRequest('Move or delete its sub-groups first');
  if ((await selectRows('SELECT count(*) n FROM AccountLedgers WHERE groupId = ?', [id]))[0].n)
    throw badRequest('Move its ledgers to another group first');
  await runSql('DELETE FROM AccountGroups WHERE id = ?', [id]);
}
