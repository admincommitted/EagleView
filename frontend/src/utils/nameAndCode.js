// A name box with its code beside it (country, currency): the Shipping Bill file takes the code, so the code must always
// belong to the name in the box. These find the master row for what was typed.

const text = (value) => String(value ?? '').trim().toUpperCase();
const listOf = (value) => (Array.isArray(value) ? value : []);

/**
 * The country whose full name was typed. With allowStart (the box is being left) its code is enough too, and so is the
 * start of a name when only one country begins with it.
 */
export function countryByName(countries, typed, allowStart = false) {
  const name = text(typed);
  if (!name) return null;
  const list = listOf(countries);
  const exact = list.find((country) => text(country.name) === name);
  if (exact || !allowStart) return exact || null;
  const byCode = list.find((country) => text(country.code) === name);
  if (byCode) return byCode;
  const starting = list.filter((country) => text(country.name).startsWith(name));
  return starting.length === 1 ? starting[0] : null;
}

export const countryByCode = (countries, code) => (text(code) ? listOf(countries).find((country) => text(country.code) === text(code)) || null : null);

/** The currency of the Currency master with this code. */
export const currencyByCode = (currencies, typed) => (text(typed) ? listOf(currencies).find((currency) => text(currency.currencyCode) === text(typed)) || null : null);
