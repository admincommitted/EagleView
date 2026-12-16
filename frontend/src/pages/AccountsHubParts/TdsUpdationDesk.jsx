// TDS Payable Updation as iCAFFE lays it out: one page - the TDS payment voucher, its challan, and the deductions
// that challan pays for.
import { useTdsUpdation } from './TdsUpdationParts/hooks/useTdsUpdation';
import { TdsUpdationScreen } from './TdsUpdationParts/sections/TdsUpdationScreen';

export const TDS_UPDATION_DESK = 'tdsupd';

export default function TdsUpdationDesk() {
  const form = useTdsUpdation();
  return <TdsUpdationScreen form={form} />;
}
