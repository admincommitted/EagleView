// Remittance (On Account) as iCAFFE lays it out: the search on top, the remittance's boxes under it.
import { useState } from 'react';
import { useVoucherLink } from './VoucherEntryDesk';
import { useRemittanceOnAccount } from './RemittanceParts/hooks/useRemittanceOnAccount';
import { RemittanceOnAccountScreen, RemittanceSearch } from './RemittanceParts/sections/RemittanceOnAccountScreen';

export const REMITTANCE_ON_ACCOUNT_DESK = 'remonaccount';

export default function RemittanceOnAccountDesk() {
  const [refreshKey, setRefreshKey] = useState(0);
  const form = useRemittanceOnAccount({ onChanged: () => setRefreshKey((key) => key + 1) });
  useVoucherLink(form.open);
  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <RemittanceSearch look={form.look} onOpen={form.open} activeId={form.loaded ? form.loaded.id : undefined} refreshKey={refreshKey} />
      <RemittanceOnAccountScreen form={form} />
    </div>
  );
}
