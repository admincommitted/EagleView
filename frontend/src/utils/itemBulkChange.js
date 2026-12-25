// "Change Scheme/RITC Code" of the Items tab - iCAFFE's window "Select Item to Change Scheme/RITC Code": the items
// of the invoice are ticked, a new scheme code and / or a new RITC is given, and "Update Scheme/RITC Code" (or
// "Update RITC Code") puts it on every ticked item. Here are the checks before the change and the change itself.

const text = (value) => String(value ?? '').trim();

/** The two buttons of the window. */
export const CHANGE_BOTH = 'SCHEME';
export const CHANGE_RITC = 'RITC';

/**
 * '' or why the change cannot be made. schemeCodes: the codes of the scheme list (a Set; empty = the list is not
 * read, so the code is not checked against it); isNfei: NFEI is Yes on the SB Header, where every item is scheme 99.
 */
export function bulkChangeProblem({ kind, scheme, ritc, pickedCount, schemeCodes, isNfei } = {}) {
  if (!pickedCount) return 'Select the items to change';
  const code = kind === CHANGE_RITC ? '' : text(scheme).toUpperCase();
  const newRitc = text(ritc);
  if (kind === CHANGE_RITC && !newRitc) return 'Enter the New RITC Code';
  if (!code && !newRitc) return 'Enter the New Scheme Code or the New RITC Code';
  if (newRitc && !/^\d{8}$/.test(newRitc)) return 'New RITC Code must be 8 digits';
  if (code && isNfei && code !== '99') return 'NFEI is Yes on the SB Header: every item is scheme 99';
  if (code && schemeCodes && schemeCodes.size && !schemeCodes.has(code)) return `Scheme ${code} is not in the scheme list`;
  return '';
}

/**
 * The item with its new scheme and / or RITC. schemeText is the scheme as an item keeps it ("19 - DRAWBACK").
 * "Update RITC Code" leaves the scheme alone. Nothing else of the item is touched.
 */
export function withSchemeRitc(item, { kind, schemeText, ritc } = {}) {
  const next = { ...item };
  if (kind !== CHANGE_RITC && text(schemeText)) next.scheme = text(schemeText);
  if (text(ritc)) next.ritc = text(ritc);
  return next;
}
