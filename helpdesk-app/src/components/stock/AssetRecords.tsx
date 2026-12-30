import { useCallback, useState, type ReactNode } from 'react';
import { ClipboardList, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';
import { CardsSkeleton } from '@/components/common/CardsSkeleton';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyMessage, type EmptyIcon } from '@/components/common/EmptyMessage';
import { Notice } from '@/components/common/Notice';
import { RemovableFiles } from '@/components/common/RemovableFiles';
import { TitledCard } from '@/components/common/TitledCard';
import { TicketRow } from '@/components/tickets/TicketRow';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ASSET_ACTIONS, type AssetActionKind } from '@/constants/assetActions';
import type { AssetCardControl } from '@/hooks/useAssetCard';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { openAssetAction } from '@/lib/assetNavigation';
import { dayText } from '@/lib/assetText';
import { rupees } from '@/lib/purchaseText';
import { isPhoto } from '@/lib/ticketText';
import { helpdeskApi } from '@/services/helpdeskApi';
import type { AssetCardData, ServiceLine } from '@/types/asset';
import { ContractCard } from './ContractCard';
import { HistoryCard } from './HistoryCard';
import { RecordCard } from '@/components/common/RecordCard';
import { RepairCard } from './RepairCard';

interface RecordsProps {
  card: AssetCardData;
  control: AssetCardControl;
}

function AddRecordButton({ kind, assetId }: { kind: AssetActionKind; assetId: number }) {
  const { icon, label } = ASSET_ACTIONS[kind];
  return (
    <Button icon={icon} variant="secondary" size="sm" onPress={() => openAssetAction(kind, [assetId])}>
      <Text>{label}</Text>
    </Button>
  );
}

function RecordList({
  count,
  icon,
  emptyText,
  children,
}: {
  count: number;
  icon: EmptyIcon;
  emptyText: string;
  children: ReactNode;
}) {
  return count > 0 ? <View className="gap-2">{children}</View> : <EmptyMessage icon={icon} text={emptyText} />;
}

/** The photos and papers kept on the asset. */
export function AssetFiles({ card, control }: RecordsProps) {
  const { asset } = card;
  const { rights, busyWith, removePhoto, removeDocument } = control;
  const photos = asset.photos.map((url, id) => ({ id, url, name: `Photo ${id + 1}` }));
  const documents = asset.documents.map(({ url, name, addedOn }, id) => ({
    id,
    url,
    name,
    // a PDF shows its name itself
    caption: [isPhoto(url) && name, dayText(addedOn)].filter(Boolean).join('  |  '),
  }));
  return (
    <>
      <TitledCard title={`Photos (${photos.length})`}>
        {photos.length > 0 && (
          <RemovableFiles
            files={photos}
            mayRemove={() => rights.add}
            isRemoving={busyWith === 'removeFile'}
            onRemove={(file) => removePhoto(file.url)}
          />
        )}
        {rights.add && <AddRecordButton kind="photos" assetId={asset.id} />}
        {photos.length === 0 && !rights.add && <Text className="text-[13px] text-muted-foreground">No photo yet</Text>}
      </TitledCard>
      <TitledCard title={`Documents (${documents.length})`}>
        {documents.length > 0 && (
          <RemovableFiles
            files={documents}
            mayRemove={() => rights.add}
            isRemoving={busyWith === 'removeFile'}
            onRemove={(file) => removeDocument(file.url)}
          />
        )}
        {rights.add && <AddRecordButton kind="document" assetId={asset.id} />}
        {documents.length === 0 && !rights.add && (
          <Text className="text-[13px] text-muted-foreground">No document yet</Text>
        )}
      </TitledCard>
    </>
  );
}

export function AssetServices({ card, control }: RecordsProps) {
  const { rights, busyWith, deleteService } = control;
  const [deleting, setDeleting] = useState<ServiceLine | null>(null);
  const confirmDelete = async () => {
    if (deleting) await deleteService(deleting.id);
    setDeleting(null);
  };
  return (
    <>
      {rights.add && <AddRecordButton kind="service" assetId={card.asset.id} />}
      <RecordList count={card.services.length} icon={ClipboardList} emptyText="No service yet">
        {card.services.map((line) => (
          <RecordCard
            key={line.id}
            date={dayText(line.serviceDate)}
            title={line.serviceType}
            badge={
              rights.remove && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="-my-2 h-8 w-8"
                  accessibilityLabel={`Delete ${line.serviceType}`}
                  onPress={() => setDeleting(line)}
                >
                  <Icon as={Trash2} size={16} className="text-destructive" />
                </Button>
              )
            }
            facts={[
              { label: 'Vendor', value: line.vendorName },
              { label: 'Cost', value: line.cost === null ? null : rupees(line.cost) },
              { label: 'Reading', value: line.reading },
              { label: 'Next due', value: dayText(line.nextDueDate) },
              { label: 'Remarks', value: line.remarks },
            ]}
          />
        ))}
      </RecordList>
      <ConfirmDialog
        isOpen={deleting !== null}
        title="Delete this service?"
        text={`${deleting?.serviceType} of ${dayText(deleting?.serviceDate)} can not be brought back.`}
        confirmLabel="Delete"
        confirmIcon={Trash2}
        isBusy={busyWith === 'deleteService'}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

export function AssetRepairs({ card }: { card: AssetCardData }) {
  return (
    <RecordList count={card.repairs.length} icon="repair" emptyText="Never sent for repair">
      {card.repairs.map((repair) => (
        <RepairCard key={repair.id} repair={repair} />
      ))}
    </RecordList>
  );
}

export function AssetContracts({ card }: { card: AssetCardData }) {
  return (
    <RecordList count={card.contracts.length} icon="contract" emptyText="No AMC, insurance or other contract covers it">
      {card.contracts.map((contract) => (
        <ContractCard key={contract.id} contract={contract} />
      ))}
    </RecordList>
  );
}

export function AssetHistory({ card }: { card: AssetCardData }) {
  return (
    <RecordList count={card.history.length} icon="history" emptyText="No history">
      {card.history.map((line) => (
        <HistoryCard key={line.id} line={line} />
      ))}
    </RecordList>
  );
}

/** The Help Desk tickets raised about the asset; loaded only when its chip is pressed. */
export function AssetTickets({ card }: { card: AssetCardData }) {
  const { id } = card.asset;
  const { data: tickets, error } = useLoadOnFocus(useCallback(() => helpdeskApi.assetTickets(id), [id]));
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!tickets) return <CardsSkeleton label="Loading the tickets" />;
  if (tickets.length === 0) return <EmptyMessage icon="helpDesk" text="No ticket was raised about it" />;
  return (
    <View className="gap-2">
      {tickets.map((ticket) => (
        <TicketRow key={ticket.id} ticket={ticket} scope="all" />
      ))}
    </View>
  );
}
