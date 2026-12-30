import type { ReactNode } from 'react';
import { ToneBadge } from '@/components/common/ToneBadge';
import type { Tone } from '@/constants/tones';
import { openAsset } from '@/lib/assetNavigation';
import { dayText, isLate } from '@/lib/assetText';
import { rupees } from '@/lib/purchaseText';
import type { AssetRepair, RepairLine } from '@/types/asset';
import { RecordCard } from '@/components/common/RecordCard';

function lookOf(repair: AssetRepair): { tone: Tone; text: string } {
  if (isLate(repair)) return { tone: 'red', text: 'Late' };
  return repair.status === 'OPEN' ? { tone: 'orange', text: 'With vendor' } : { tone: 'green', text: 'Back' };
}

/** A repair; on the page of all repairs it says which asset it is about too. */
export function RepairCard({ repair, children }: { repair: AssetRepair | RepairLine; children?: ReactNode }) {
  const asset = 'assetName' in repair ? repair : null;
  const look = lookOf(repair);
  return (
    <RecordCard
      code={asset?.assetTag}
      date={asset ? '' : dayText(repair.sentDate)}
      title={asset?.assetName ?? repair.problem ?? 'Repair'}
      tone={look.tone}
      badge={<ToneBadge {...look} />}
      onPress={asset ? () => openAsset(repair.assetId) : undefined}
      facts={[
        { label: 'Problem', value: asset && repair.problem },
        { label: 'Vendor', value: repair.vendorName },
        { label: 'Held by', value: asset && asset.assignedTo },
        { label: 'Sent on', value: asset && dayText(repair.sentDate) },
        { label: 'Expected back', value: repair.status === 'OPEN' ? dayText(repair.expectedDate) : null },
        { label: 'Back on', value: dayText(repair.returnDate) },
        { label: 'Cost', value: repair.cost === null ? null : rupees(repair.cost) },
        { label: 'Remarks', value: repair.remarks },
      ]}
    >
      {children}
    </RecordCard>
  );
}
