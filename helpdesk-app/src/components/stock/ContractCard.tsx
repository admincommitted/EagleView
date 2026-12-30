import { View } from 'react-native';
import { FileTile } from '@/components/common/FileTile';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { CONTRACT_TYPES } from '@/constants/assets';
import { dayText, tagOf } from '@/lib/assetText';
import { rupees } from '@/lib/purchaseText';
import type { AssetContract, ContractLine } from '@/types/asset';
import { DaysLeftBadge } from './DaysLeftBadge';
import { RecordCard } from '@/components/common/RecordCard';

const TAGS_SHOWN = 4;

function assetsText(assets: ContractLine['assets']) {
  const names = assets.slice(0, TAGS_SHOWN).map(tagOf).join(', ');
  return assets.length > TAGS_SHOWN ? `${names} and ${assets.length - TAGS_SHOWN} more` : names;
}

interface ContractCardProps {
  contract: AssetContract | ContractLine;
  onPress?: () => void;
}

/** An AMC, insurance ...; on the page of all contracts it says which assets it covers too. */
export function ContractCard({ contract, onPress }: ContractCardProps) {
  const line = 'assets' in contract ? contract : null;
  const type = CONTRACT_TYPES.find((one) => one.value === contract.contractType)?.label ?? contract.contractType;
  return (
    <RecordCard
      code={type}
      date={contract.contractNo}
      title={contract.vendorName || 'No vendor'}
      onPress={onPress}
      badge={
        contract.isActive ? (
          line && <DaysLeftBadge daysLeft={line.daysLeft} />
        ) : (
          <Badge variant="neutral">
            <Text>Ended</Text>
          </Badge>
        )
      }
      facts={[
        { label: 'Assets', value: line && assetsText(line.assets) },
        { label: 'From', value: dayText(contract.startDate) },
        { label: 'Till', value: dayText(contract.endDate) },
        { label: 'Amount', value: contract.amount === null ? null : rupees(contract.amount) },
        { label: 'Visits a year', value: contract.visitsPerYear ? String(contract.visitsPerYear) : null },
        { label: 'Contact', value: [contract.contactName, contract.contactPhone].filter(Boolean).join(' - ') },
        { label: 'Remarks', value: contract.remarks },
      ]}
    >
      {contract.documentUrl && (
        <View className="flex-row">
          <FileTile file={{ id: contract.id, name: 'Document', url: contract.documentUrl }} />
        </View>
      )}
    </RecordCard>
  );
}
