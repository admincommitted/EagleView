// Remittance (Clubbing & Posting) as iCAFFE lays it out: the query on top, the three steps under it.
import { useRemittanceClubbing } from './RemittanceParts/hooks/useRemittanceClubbing';
import { ClubbingQuery, RemittanceClubbingScreen } from './RemittanceParts/sections/RemittanceClubbingScreen';

export const REMITTANCE_CLUBBING_DESK = 'remittance';

export default function RemittanceClubbingDesk() {
  const form = useRemittanceClubbing();
  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <ClubbingQuery look={form.look} onOpen={form.open} activeId={form.club ? form.club.id : undefined} refreshKey={form.refreshKey} />
      <RemittanceClubbingScreen form={form} />
    </div>
  );
}
