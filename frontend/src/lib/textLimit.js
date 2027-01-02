import { colorForStyle } from './oldBrowserColors.js';

/**
 * A box whose text goes into a customs file with fixed field lengths.
 *
 * Gives the props for that box: typing stops at `limit`, and a text that is already longer - a party picked from the
 * master, a job read from a file, an old job - turns the box red and says how long it is and how long it may be.
 * `fileName` is the file the length comes from ("Shipping Bill", "Bill of Entry"). A box without a limit gets nothing.
 */
export function lengthProps(limit, text, fileName) {
  if (!limit) return {};
  const length = String(text ?? '').length;
  if (length <= limit) return { maxLength: limit };
  return {
    maxLength: limit,
    'aria-invalid': true,
    title: `${length} characters - the ${fileName} takes ${limit}. Shorten it by ${length - limit}.`,
    // the red border of an invalid box alone is easy to miss in a dense form
    // (colorForStyle: an old browser cannot mix colours itself and would show no red at all)
    style: { backgroundColor: colorForStyle('color-mix(in srgb, var(--destructive) 12%, transparent)') },
  };
}
