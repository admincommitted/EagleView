// Approval System as iCAFFE lays it out: one page - search the vouchers of a sub type, then approve, reject or print them.
import { useApprovalSystem } from './ApprovalSystemParts/hooks/useApprovalSystem';
import { ApprovalSystemScreen } from './ApprovalSystemParts/sections/ApprovalSystemScreen';

export const APPROVAL_SYSTEM_DESK = 'approvalsys';

export default function ApprovalSystemDesk() {
  const form = useApprovalSystem();
  return <ApprovalSystemScreen form={form} />;
}
