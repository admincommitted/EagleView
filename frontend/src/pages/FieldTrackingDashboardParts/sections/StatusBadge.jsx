import { Badge } from '@/components/ui';
import { statusBadgeVariant } from '../agentStatus';

export default function StatusBadge({ status }) {
  return <Badge variant={statusBadgeVariant(status)}><span className="tw:size-1.5 tw:rounded-full tw:bg-current" /> {status}</Badge>;
}
