// The code a shipping bill carries for a foreign port. By air it is the 3-letter airport code, by sea the 5-letter
// UN/LOCODE - as the office's own files have it: iCAFFE job 33401 of 28-Dec-2026 carries IND for Indianapolis in the
// flat file and in the ICEGATE JSON alike, and all 31 air jobs filed that day carry three letters. A job that still
// holds the 5-letter form of the place (its country + those three letters: USIND) is filed as IND.

const upper = (value) =>
  String(value ?? '')
    .trim()
    .toUpperCase();

export const isAirJob = (shipmentMode) => /^A/.test(upper(shipmentMode));

/**
 * `code` as an air job files it: a 5-letter foreign code that begins with the country of that port loses the
 * country. An Indian code, a code of another length, a name typed in the box and a job by sea or land stay as
 * they are.
 */
export function filedPortCode(code, countryCode, shipmentMode) {
  const typed = String(code ?? '').trim();
  const country = upper(countryCode);
  if (!isAirJob(shipmentMode) || country.length !== 2 || country === 'IN') return typed;
  const letters = upper(typed);
  return /^[A-Z]{5}$/.test(letters) && letters.startsWith(country) ? letters.slice(2) : typed;
}
