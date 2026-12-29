// "Move to Consumables": units of a PO line taken in as separate assets by mistake (paper, labels, toner ...) go into
// consumable stock as a count, and their asset records are removed. This file holds the rules, without the database.
//
// An asset may be moved only while it is still nothing but stock: in stock, never given to anyone, never repaired, on
// no contract. And a PO line moves as a whole: with some of its units left as assets, Stock Inward would show the rest
// of the line as still to come.
const text = (value) => String(value ?? '').trim();
const tagOf = (asset) => text(asset.assetTag) || `asset ${asset.id}`;
const TAGS_SHOWN = 5;
const shown = (assets) => {
  const tags = assets.map(tagOf);
  return tags.slice(0, TAGS_SHOWN).join(', ') + (tags.length > TAGS_SHOWN ? ` and ${tags.length - TAGS_SHOWN} more` : '');
};

/**
 * What stands in the way of moving these assets, as lines for the operator (empty when nothing does).
 *   used        ids of the assets that have a history beyond their inward (given out, returned, moved, repaired, on a
 *               contract, serviced)
 *   lineUnits   Map of PO line id -> how many assets that line has in all
 *   lineNames   Map of PO line id -> "PO-2026-0004: ITEM NAME", for the message
 */
export function moveProblems(assets, { used = new Set(), lineUnits = new Map(), lineNames = new Map() } = {}) {
  const problems = [];
  if (!assets.length) return ['Tick the assets to move'];
  const notInStock = assets.filter((asset) => asset.status !== 'IN_STOCK' || text(asset.assignedTo));
  if (notInStock.length) problems.push(`Only assets In Stock can be moved - not ${shown(notInStock)}`);
  const usedOnes = assets.filter((asset) => used.has(asset.id) && !notInStock.includes(asset));
  if (usedOnes.length) problems.push(`These have been used as assets (given out, repaired or on a contract) and stay assets: ${shown(usedOnes)}`);
  const tickedPerLine = new Map();
  for (const asset of assets) if (asset.poItemId) tickedPerLine.set(asset.poItemId, (tickedPerLine.get(asset.poItemId) || 0) + 1);
  for (const [lineId, ticked] of tickedPerLine) {
    const units = lineUnits.get(lineId) || ticked;
    if (ticked < units) problems.push(`${lineNames.get(lineId) || 'A PO line'}: tick all ${units} units of the line (${ticked} ticked) - a PO line moves as a whole`);
  }
  return problems;
}

/**
 * The stock entries the move makes: one per branch + rate + PO line, with the count of units and their tags.
 * [{ branch, rate, poItemId, qty, tags, billNo }] - the bill no is the first one found on the group's assets
 */
export function stockGroups(assets) {
  const groups = new Map();
  for (const asset of assets) {
    const branch = text(asset.branch) || 'Head Office';
    const rate = Math.round((Number(asset.purchaseValue) || 0) * 100) / 100;
    const key = [branch.toUpperCase(), rate, asset.poItemId || 0].join('|');
    if (!groups.has(key)) groups.set(key, { branch, rate, poItemId: asset.poItemId || null, qty: 0, tags: [], billNo: '' });
    const group = groups.get(key);
    if (!group.billNo) group.billNo = text(asset.billNo);
    group.qty += Math.max(1, Math.round(Number(asset.quantity) || 1));
    group.tags.push(tagOf(asset));
  }
  return [...groups.values()];
}

/** "AST-00906 to AST-00910" for a run of tags, else the first few: the note kept with the stock entry. */
export function tagsNote(tags) {
  const sorted = [...tags].sort();
  if (sorted.length <= 2) return sorted.join(', ');
  return `${sorted[0]} to ${sorted[sorted.length - 1]} (${sorted.length} units)`;
}
