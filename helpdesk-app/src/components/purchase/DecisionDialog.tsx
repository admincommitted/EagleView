import { useState } from 'react';
import { Check, Pause, X, type LucideIcon } from 'lucide-react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FormField } from '@/components/common/FormField';
import type { ButtonProps } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { PoDecision } from '@/constants/purchase';
import type { PoControl } from '@/hooks/usePurchaseOrder';
import { rupees } from '@/lib/purchaseText';
import type { PurchaseOrder } from '@/types/purchase';

const REMARKS_MAX = 500;

interface DecisionLook {
  label: string;
  icon: LucideIcon;
  variant: ButtonProps['variant'];
  /** asked for when the remarks are empty; without it they are optional */
  reasonNeeded?: string;
}

export const DECISIONS: Record<PoDecision, DecisionLook> = {
  Approved: { label: 'Approve', icon: Check, variant: 'default' },
  Rejected: {
    label: 'Reject',
    icon: X,
    variant: 'destructive',
    reasonNeeded: 'Write why it is rejected',
  },
  Hold: { label: 'Hold', icon: Pause, variant: 'default', reasonNeeded: 'Write why it is put on hold' },
};

interface DecisionDialogProps {
  order: PurchaseOrder;
  decision: PoDecision;
  control: PoControl;
  onClose: () => void;
}

/** Approves, rejects or holds a purchase order with the approver's remarks. */
export function DecisionDialog({ order, decision, control, onClose }: DecisionDialogProps) {
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const { label, icon, variant, reasonNeeded } = DECISIONS[decision];
  const remarksLabel = reasonNeeded ? 'Remarks' : 'Remarks (optional)';

  const confirm = async () => {
    if (reasonNeeded && !remarks.trim()) {
      setError(reasonNeeded);
      return;
    }
    if (await control.decide(decision, remarks)) onClose();
  };
  const changeRemarks = (text: string) => {
    setRemarks(text);
    setError('');
  };

  return (
    <ConfirmDialog
      isOpen
      title={`${label} ${order.poNumber}?`}
      text={`${order.Vendor?.vendorName ?? 'No vendor'}, ${rupees(order.totalAmount)}. Who made the PO is told by e-mail.`}
      confirmLabel={label}
      confirmIcon={icon}
      confirmVariant={variant}
      isBusy={control.busyWith === 'decide'}
      onConfirm={confirm}
      onCancel={onClose}
    >
      <FormField label={remarksLabel} error={error}>
        {/* no value: the dialog is drawn a moment later than the typing, and a set value would jump */}
        <Textarea accessibilityLabel={remarksLabel} maxLength={REMARKS_MAX} onChangeText={changeRemarks} />
      </FormField>
    </ConfirmDialog>
  );
}
