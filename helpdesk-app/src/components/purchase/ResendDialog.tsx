import { useEffect, useState } from 'react';
import { Send } from 'lucide-react-native';
import { View } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Facts, type Fact } from '@/components/common/Facts';
import { Notice } from '@/components/common/Notice';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import type { PoControl } from '@/hooks/usePurchaseOrder';
import { errorMessage } from '@/services/axiosInstance';
import { purchaseApi } from '@/services/purchaseApi';
import type { PurchaseOrder } from '@/types/purchase';

interface ResendDialogProps {
  order: PurchaseOrder;
  control: PoControl;
  onClose: () => void;
}

/** Sends the approval request again, after showing where it goes. */
export function ResendDialog({ order, control, onClose }: ResendDialogProps) {
  const [contact, setContact] = useState<Fact[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const { email, phone } = await purchaseApi.approvalContact(order.id);
        setContact([
          { label: 'E-mail', value: email || 'Not set - none is sent' },
          { label: 'WhatsApp', value: phone || 'Not set - none is sent' },
        ]);
      } catch (failure) {
        setError(errorMessage(failure));
      }
    };
    void load();
  }, [order.id]);

  const confirm = async () => {
    await control.resend();
    onClose();
  };

  return (
    <ConfirmDialog
      isOpen
      title={`Send ${order.poNumber} again?`}
      text="The approval request goes out once more by e-mail and WhatsApp."
      confirmLabel="Send again"
      confirmIcon={Send}
      confirmVariant="default"
      isBusy={control.busyWith === 'resend'}
      onConfirm={confirm}
      onCancel={onClose}
    >
      {error !== '' && <Notice tone="error">{error}</Notice>}
      {contact && <Facts facts={contact} />}
      {!contact && error === '' && (
        <SkeletonGroup label="Loading where it goes">
          <View className="gap-2.5">
            <Skeleton className="w-3/4" />
            <Skeleton className="w-2/3" />
          </View>
        </SkeletonGroup>
      )}
    </ConfirmDialog>
  );
}
