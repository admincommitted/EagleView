// The last day Settings > Validity Alerts gives a scheme, read straight from the saved list. The Shipping Bill builder
// and the Export screen both ask here, so the row the screen shows and the row the file carries follow one date.
import { AppSetting } from '../../../models/index.js';
import { LIST_KEY, lastDayOf, linesOfSaved } from './validityRules.js';

/**
 * yyyy-mm-dd of the last day of the scheme with this Shipping Bill check ('RODTEP', 'ROSCTL'); '' when the list has
 * no such line or cannot be read - nothing is then known, and whoever asked goes on as before.
 */
export async function schemeLastDay(sbCheck) {
  try {
    const saved = await AppSetting.findOne({ where: { key: LIST_KEY }, attributes: ['value'], raw: true });
    return lastDayOf(linesOfSaved(saved && saved.value), sbCheck);
  } catch {
    return '';
  }
}
