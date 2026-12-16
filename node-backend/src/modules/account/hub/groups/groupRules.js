// The Groups screen (as on iCAFFE): a tree of account groups; a group is added or changed in the "Node Details" window.
// A group under another one always carries its parent's Group Type and Sub Type. No database here, so the checks can
// be run on their own.

// [value kept in AccountGroups.nature, name on the screen]
export const GROUP_TYPES = [
  ['Assets', 'Asset'],
  ['Liabilities', 'Liabilities'],
  ['Income', 'Income'],
  ['Expenses', 'Expense'],
];
export const SUB_TYPES = [
  'None',
  'Airline',
  'OtherIata',
  'SubAgent',
  'Shipper',
  'Tieup',
  'Employee',
  'OtherParty',
  'Shipline',
  'Bank',
  'Cash',
  'Journal',
  'Others',
  'Expense',
  'Income',
  'UnderBalSheet',
];
export const GROUP_TICKS = ['isPrimary', 'isEditable', 'affectsProfit', 'toTally', 'tallyAlter'];
const NATURES = GROUP_TYPES.map(([nature]) => nature);
const isOn = (value) => value === true || value === 1 || value === '1' || value === 'true';

/** A refused group: the message goes to the screen as it is. */
const refuse = (message) => Object.assign(new Error(message), { status: 400 });

/**
 * What Node Details saves. `parent` is the group it stands under (nothing for a top group) and `current` the group as
 * it is saved now (nothing for a new one): a tick that the request does not carry keeps its saved value.
 */
export function groupDetailsOf(body, parent, current = {}) {
  const name = String(body.name ?? current.name ?? '').trim();
  if (!name) throw refuse('Enter Group Name.');
  const nature = parent ? parent.nature : body.nature || current.nature;
  if (!NATURES.includes(nature)) throw refuse('Choose the Group Type (Asset, Liabilities, Income or Expense)');
  const ownSubType = body.subType || current.subType || 'None';
  const subType = parent ? parent.subType || 'None' : ownSubType;
  if (!SUB_TYPES.includes(subType)) throw refuse('Sub Type is not one of the choices');
  const ticks = Object.fromEntries(
    GROUP_TICKS.map((key) => [key, (body[key] === undefined ? isOn(current[key]) : isOn(body[key])) ? 1 : 0]),
  );
  return { name, nature, subType, ...ticks };
}

/** Where a new group stands among the groups of its parent: before the first one or after the last. */
export function orderOfNewGroup(addOrder, siblingOrders) {
  // a group saved before places were kept has none
  const orders = siblingOrders
    .filter((order) => order !== null && order !== undefined && order !== '')
    .map(Number)
    .filter(Number.isFinite);
  if (!orders.length) return 0;
  return addOrder === 'begin' ? Math.min(...orders) - 1 : Math.max(...orders) + 1;
}

/** The tree in the order the screen shows it: by the saved place, then by name. */
export const inTreeOrder = (first, second) => {
  const firstOrder =
    Number.isFinite(Number(first.sortOrder)) && first.sortOrder !== null
      ? Number(first.sortOrder)
      : Number.MAX_SAFE_INTEGER;
  const secondOrder =
    Number.isFinite(Number(second.sortOrder)) && second.sortOrder !== null
      ? Number(second.sortOrder)
      : Number.MAX_SAFE_INTEGER;
  return firstOrder - secondOrder || String(first.name).localeCompare(String(second.name));
};
