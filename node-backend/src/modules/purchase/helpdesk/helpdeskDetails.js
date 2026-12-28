// What the Help Desk is shown about the person behind a ticket and about the machine it is for: where he sits and
// how to reach him, and the computer's network details - so a resolver can walk to the seat, ring him or reach the
// machine without asking first. Pure: nothing here reads the database.

const clean = (value) => String(value == null ? '' : value).trim();

/** The user columns a contact card is made of. */
export const PERSON_ATTRIBUTES = [
  'id',
  'username',
  'fullName',
  'designation',
  'department',
  'branch',
  'seatNo',
  'contactNumber',
  'email',
];

/** The contact card of a user: name, designation, department, branch, seat, mobile and mail ('' where not filled). */
export function personCard(user) {
  if (!user) return null;
  return {
    id: Number(user.id) || null,
    name: clean(user.fullName) || clean(user.username),
    designation: clean(user.designation),
    department: clean(user.department),
    branch: clean(user.branch),
    seatNo: clean(user.seatNo).toUpperCase(),
    mobile: clean(user.contactNumber),
    email: clean(user.email),
  };
}

// the boxes of an asset's category that help to reach or to recognise a machine, in the order they are shown
export const MACHINE_FIELDS = [
  ['ipAddress', 'IP Address'],
  ['computerName', 'Computer Name'],
  ['macAddress', 'MAC Address'],
  ['os', 'Operating System'],
];

/** The category boxes of an asset as an object: they are kept as JSON text, and a broken text counts as empty. */
export function detailsOf(asset) {
  const kept = asset && asset.details;
  if (kept && typeof kept === 'object') return kept;
  try {
    const read = JSON.parse(kept || '{}');
    return read && typeof read === 'object' ? read : {};
  } catch {
    return {};
  }
}

/** The filled network boxes of an asset, as [{ key, label, value }] in the order of MACHINE_FIELDS. */
export function machineLines(asset) {
  const details = detailsOf(asset);
  return MACHINE_FIELDS.map(([key, label]) => ({ key, label, value: clean(details[key]) })).filter(
    (line) => line.value,
  );
}

/** The asset columns a machine card is made of. */
export const MACHINE_ATTRIBUTES = [
  'id',
  'assetTag',
  'assetName',
  'brand',
  'model',
  'serialNo',
  'location',
  'assignedUserId',
  'details',
];

/** The machine a ticket is for: what it is, where it stands, and its network boxes. */
export function machineCard(asset) {
  if (!asset) return null;
  return {
    name: clean(asset.assetName),
    brand: [clean(asset.brand), clean(asset.model)].filter(Boolean).join(' '),
    serialNo: clean(asset.serialNo),
    location: clean(asset.location),
    lines: machineLines(asset),
  };
}
