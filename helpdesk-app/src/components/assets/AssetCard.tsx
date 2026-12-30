import { router } from 'expo-router';
import { LifeBuoy } from 'lucide-react-native';
import { View } from 'react-native';
import { Facts } from '@/components/common/Facts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { dayOf } from '@/lib/ticketText';
import type { MyAsset } from '@/types/helpdesk';

// what IT asks for on the phone
const SHOWN_MACHINE_LINES = ['ipAddress', 'computerName'];

/** An asset the user holds, with a button that raises a ticket about it. */
export function AssetCard({ asset }: { asset: MyAsset }) {
  const raiseTicket = () =>
    router.push({
      pathname: '/new-ticket',
      params: { assetId: asset.id, assetTag: asset.tag, assetName: asset.name },
    });

  return (
    <Card className="gap-2.5 px-3">
      <View className="gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text className="text-xs font-semibold text-primary">{asset.tag}</Text>
          <Text numberOfLines={1} className="flex-1 text-xs text-muted-foreground">
            {asset.category}
          </Text>
          {asset.openTickets > 0 && (
            <Badge variant="warning">
              <Text>{asset.openTickets} open</Text>
            </Badge>
          )}
        </View>
        <Text numberOfLines={2} className="text-sm font-semibold">
          {asset.name}
        </Text>
      </View>
      <Facts
        facts={[
          { label: 'Brand / Model', value: asset.brand },
          { label: 'Serial No.', value: asset.serialNo },
          ...asset.machine.filter((line) => SHOWN_MACHINE_LINES.includes(line.key)),
          { label: 'Branch', value: [asset.branch, asset.location].filter(Boolean).join(' - ') },
          { label: 'With you since', value: asset.assignedDate && dayOf(asset.assignedDate) },
        ]}
      />
      <Button
        icon={LifeBuoy}
        variant="secondary"
        size="sm"
        accessibilityLabel={`Raise a ticket about ${asset.tag}`}
        onPress={raiseTicket}
      >
        <Text>Raise ticket</Text>
      </Button>
    </Card>
  );
}
