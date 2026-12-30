import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { HISTORY_ACTION_TEXT, type HistoryAction } from '@/constants/assets';
import { openAsset } from '@/lib/assetNavigation';
import { dayText } from '@/lib/assetText';
import type { HistoryLine } from '@/types/asset';
import { RecordCard } from '@/components/common/RecordCard';

const ACTION_VARIANTS: Partial<Record<HistoryAction, BadgeProps['variant']>> = {
  ASSIGN: 'info',
  TRANSFER: 'info',
  REPAIR_OUT: 'warning',
  DISCARD: 'danger',
};

/** Something that happened to an asset; on the page of all assets it says which one too. */
export function HistoryCard({ line }: { line: HistoryLine }) {
  const action = HISTORY_ACTION_TEXT[line.action] ?? line.action;
  const holder = [line.assignedTo, line.department].filter(Boolean).join(' - ');
  const isOfAll = line.assetName !== undefined;
  return (
    <RecordCard
      code={line.assetTag ?? ''}
      date={dayText(line.actionDate)}
      title={isOfAll ? (line.assetName ?? '') : holder || line.branch || action}
      onPress={isOfAll ? () => openAsset(line.assetId) : undefined}
      badge={
        <Badge variant={ACTION_VARIANTS[line.action] ?? 'success'}>
          <Text>{action}</Text>
        </Badge>
      }
      facts={[
        { label: 'Held by', value: isOfAll ? holder : null },
        { label: 'Branch', value: isOfAll || holder ? line.branch : null },
        { label: 'Remarks', value: line.remarks },
        { label: 'Done by', value: line.doneBy },
      ]}
    />
  );
}
