import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Card, DateInput, Field, FieldGrid, Input, gridSpan } from '@/components/ui';
import PartyPicker from './PartyPicker';

// text colour of the read-only status box
const STATUS_CLASS = {
  Draft: 'tw:text-muted-foreground',
  Active: 'tw:text-success',
};

const chipTextClass = (contract) => {
  if (contract.expired) return 'tw:text-muted-foreground/60';
  return contract.status === 'Active' ? 'tw:text-success' : 'tw:text-muted-foreground';
};

function SavedContractChips({ contracts, openId, onOpen, onNewForCustomer }) {
  return (
    <div className={cn(gridSpan(5), 'tw:flex tw:flex-wrap tw:items-center tw:gap-1 tw:text-[11px]')}>
      <span className="tw:text-muted-foreground">Saved:</span>
      {contracts.map((contract) => (
        <Button key={contract.id} size="sm" title={`Valid to ${contract.validTo || '-'}`} onClick={() => onOpen(contract.id)}
          className={cn('tw:rounded-full', chipTextClass(contract), String(contract.id) === String(openId) && 'tw:border-primary tw:bg-primary/10')}>
          {contract.contractNo} {'·'} {contract.expired ? 'Expired' : contract.status}
        </Button>
      ))}
      <Button size="sm" className="tw:rounded-full tw:border-dashed tw:text-primary" onClick={onNewForCustomer}>+ New for this customer</Button>
    </div>
  );
}

export default function ContractHeaderForm({ header, onHeaderChange, parties, onPartyPick, contracts, contractId, onOpenContract, onNewForCustomer }) {
  const customerContracts = header.customer ? contracts.filter((contract) => String(contract.partyId) === String(header.customer)) : [];

  return (
    <Card className="tw:p-5">
      <FieldGrid>
        <PartyPicker label="Customer / Party" required parties={parties} value={header.customer} onChange={onPartyPick} />
        <Field label="Contract Reference No">
          <Input className="tw:font-bold" value={header.contractNo} disabled />
        </Field>
        <Field label="Valid From" required>
          <DateInput value={header.validFrom} onValueChange={(value) => onHeaderChange('validFrom', value)} />
        </Field>
        <Field label="Valid To" required>
          <DateInput value={header.validTo} onValueChange={(value) => onHeaderChange('validTo', value)} />
        </Field>
        <Field label="Status">
          <Input readOnly value={header.status || ''} leftIcon={header.status === 'Pending Approval' ? Clock : undefined}
            className={cn('tw:font-bold', STATUS_CLASS[header.status] || 'tw:text-warning')} />
        </Field>
        {customerContracts.length > 0 && (
          <SavedContractChips contracts={customerContracts} openId={contractId} onOpen={onOpenContract} onNewForCustomer={onNewForCustomer} />
        )}
      </FieldGrid>
    </Card>
  );
}
