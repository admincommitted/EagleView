// The AWBs of a CASS fortnight as the freight side's Cargo Sales Report works them out (utils/awb/awbReports.js):
// per AWB the weight charge, valuation, tax, due carrier and due agent split prepaid / collect, and the commission.
import { Airline, Airwaybill, AwbOtherCharge, AwbRateLine, HouseAWB } from '../../../../models/index.js';
import { buildCsr } from '../../../../utils/awb/awbReports.js';

/** The AWBs of the fortnight 'YYYY-MM-1|2'; `scopeWhere` limits them to the branch of the top bar (awbBranch.js). */
export async function csrItemsOf(period, scopeWhere) {
  const report = await buildCsr({ Airwaybill, HouseAWB, Airline, AwbRateLine, AwbOtherCharge, scopeWhere }, { period });
  return report.items;
}
