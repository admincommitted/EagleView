import { useState } from 'react';
import { router } from 'expo-router';
import { Pencil, Send } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { FormFooter } from '@/components/common/FormFooter';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import type { PoDecision } from '@/constants/purchase';
import type { PoControl } from '@/hooks/usePurchaseOrder';
import type { PurchaseRights } from '@/lib/purchaseRights';
import { canBeDecided, canBeEdited, canBeSentAgain } from '@/lib/purchaseText';
import type { PurchaseOrder } from '@/types/purchase';
import { DecisionDialog, DECISIONS } from './DecisionDialog';
import { ResendDialog } from './ResendDialog';

const DECISION_ORDER: PoDecision[] = ['Approved', 'Rejected', 'Hold'];

interface PoActionBarProps {
  order: PurchaseOrder;
  control: PoControl;
  rights: PurchaseRights['orders'];
}

/** What this user may do with the purchase order now; nothing is shown when that is nothing. */
export function PoActionBar({ order, control, rights }: PoActionBarProps) {
  const [asking, setAsking] = useState<PoDecision | 'resend' | null>(null);
  const mayEdit = rights.edit && canBeEdited(order);
  const mayResend = rights.add && canBeSentAgain(order);
  const decisions =
    rights.decide && canBeDecided(order) ? DECISION_ORDER.filter((decision) => decision !== order.status) : [];

  const close = () => setAsking(null);
  if (!mayEdit && !mayResend && decisions.length === 0) return null;

  return (
    <FormFooter>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 8 }}
      >
        {decisions.map((decision) => (
          <Button
            key={decision}
            icon={DECISIONS[decision].icon}
            size="sm"
            variant={decision === 'Approved' ? 'default' : 'outline'}
            onPress={() => setAsking(decision)}
          >
            <Text>{DECISIONS[decision].label}</Text>
          </Button>
        ))}
        {mayEdit && (
          <Button
            icon={Pencil}
            size="sm"
            variant={decisions.length > 0 ? 'outline' : 'default'}
            onPress={() => router.push({ pathname: '/po/form', params: { id: order.id } })}
          >
            <Text>Edit</Text>
          </Button>
        )}
        {mayResend && (
          <Button icon={Send} size="sm" variant="outline" onPress={() => setAsking('resend')}>
            <Text>Send again</Text>
          </Button>
        )}
      </ScrollView>
      {asking === 'resend' && <ResendDialog order={order} control={control} onClose={close} />}
      {asking && asking !== 'resend' && (
        <DecisionDialog order={order} decision={asking} control={control} onClose={close} />
      )}
    </FormFooter>
  );
}
