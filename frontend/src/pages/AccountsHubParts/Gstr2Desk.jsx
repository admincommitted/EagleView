// GSTR 2 as iCAFFE lays it out: one page - upload the portal's JSON, then search it against the purchase bills.
import { useGstr2 } from './Gstr2Parts/hooks/useGstr2';
import { Gstr2Screen } from './Gstr2Parts/sections/Gstr2Screen';

export const GSTR2_DESK = 'gstr2';

export default function Gstr2Desk() {
  const form = useGstr2();
  return <Gstr2Screen form={form} />;
}
