import { ToneBadge } from '@/components/common/ToneBadge';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { PO_STATUS_LOOK, type PoStatus } from '@/constants/purchase';

export function PoStatusBadge({ status }: { status: PoStatus }) {
  return <ToneBadge {...PO_STATUS_LOOK[status]} />;
}

export function UrgentBadge({ priority }: { priority: string | null }) {
  if (priority !== 'Urgent') return null;
  return (
    <Badge variant="danger">
      <Text>Urgent</Text>
    </Badge>
  );
}
