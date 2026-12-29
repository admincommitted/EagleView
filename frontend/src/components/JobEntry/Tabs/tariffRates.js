// What the Tariff master gives an item, for the item form, the job Excel and the checklist alike. Only plain values
// here - no form, no server - so node tests can run it.

// the SWS box of a new item opens with this
const USUAL_SWS_RATE = 10;
const isBlank = (value) => String(value ?? '').trim() === '';
const notificationKey = (value) => String(value ?? '').trim().toUpperCase().replace(/^0+/, '');
const serialKey = (value) => String(value ?? '').trim().toUpperCase();

/**
 * IGST of an item from its tariff line: { notnNo, srNo, rate }, or null when the master cannot tell. A notification /
 * serial that is already on the item decides the rate (an Excel often has the serial and no rate).
 */
export function igstFromTariff(tariff, igst) {
  if (!tariff || tariff.igstRate === null || tariff.igstRate === undefined) return null;
  const usual = { notnNo: tariff.igstNotnNo || '', srNo: tariff.igstSrNo || '', rate: String(tariff.igstRate) };
  const typed = igst || {};
  if (isBlank(typed.notnNo) && isBlank(typed.srNo)) return usual;

  const options = Array.isArray(tariff.igstOptions) ? tariff.igstOptions : [];
  const fitting = options.filter((option) => (isBlank(typed.notnNo) || notificationKey(option.notnNo) === notificationKey(typed.notnNo))
    && (isBlank(typed.srNo) || serialKey(option.srNo) === serialKey(typed.srNo)));
  const found = fitting.find((option) => option.srNo === usual.srNo && option.notnNo === usual.notnNo) || fitting[0];
  if (found) return { notnNo: typed.notnNo || found.notnNo, srNo: typed.srNo || found.srNo, rate: String(found.rate) };
  // a serial the list does not have: its rate is known only when every serial of this CTH has the same one
  if (tariff.igstRateVaries) return null;
  return { notnNo: typed.notnNo || '', srNo: typed.srNo || '', rate: usual.rate };
}

/** Health cess rate for an item whose health cess boxes are blank (medical goods of 9018 - 9022), else ''. */
export function healthCessFromTariff(tariff, item) {
  const rate = Number(tariff?.healthCess?.rate);
  if (!(rate > 0) || !isBlank(item.healthCessRate) || !isBlank(item.healthCessNotificationNo)) return '';
  return String(rate);
}

/**
 * The notification that takes the SWS off an item, or null. `usualRateIsBlank`: the 10 the form opens with counts as
 * not typed. Serial 56C is only for goods that pay the health cess, so not together with a health cess notification.
 */
export function swsExemptionFromTariff(tariff, item, { usualRateIsBlank = false } = {}) {
  const exemption = tariff?.swsExemption;
  if (!exemption || !isBlank(item.swsNotificationNo)) return null;
  const rateIsOpen = isBlank(item.swsRate) || (usualRateIsBlank && Number(item.swsRate) === USUAL_SWS_RATE);
  if (!rateIsOpen) return null;
  if (serialKey(exemption.srNo) === '56C' && !isBlank(item.healthCessNotificationNo)) return null;
  return exemption;
}

/**
 * The amount-per-unit side of the BCD of a tariff line ("20% or Rs 115 per kg, whichever is higher"), for an item
 * whose Specific rate box is blank: { amount, unit, basis }, else null. A master line with Rs 0 is no specific rate,
 * and the nearest line of a heading is not the item's own. Without it such an item was worked out at the rate alone.
 */
export function specificBcdFromTariff(tariff, item) {
  const bcd = tariff?.bcd;
  if (!bcd || tariff.exact === false || !(parseFloat(bcd.amount) > 0) || !isBlank(item?.bcdSpecAmount)) return null;
  return { amount: String(bcd.amount), unit: String(bcd.uqc || '').trim().toUpperCase(), basis: String(bcd.basis || '') };
}
