import { DateInput, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import CustomAutocomplete from '../../../CustomAutocomplete';
import { StockButtons, StockPanel } from './stockParts';

const PARTY_TYPES = ['Select', 'Consolidator', 'Agent'];

export default function HawbStockSection({ stock }) {
  const { hawb } = stock;
  const hasParty = hawb.partyType === 'Consolidator' || hawb.partyType === 'Agent';

  return (
    <StockPanel title="HAWB Stock">
      <FieldGrid>
        <Field label="Party Type" required>
          <SelectBox options={PARTY_TYPES} value={hawb.partyType} onValueChange={hawb.setPartyType} required />
        </Field>
        <Field label="Stock Date">
          <DateInput value={stock.stockDate} onValueChange={stock.setStockDate} />
        </Field>

        {hasParty && (
          <Field label={`${hawb.partyType} Name`} required>
            <CustomAutocomplete staticData={hawb.partyType === 'Agent' ? stock.agentOptions : stock.consolidatorOptions}
              onSelect={(option) => hawb.setPartyId(option.id)} placeholder={`SEARCH & SELECT ${String(hawb.partyType).toUpperCase()}...`} />
          </Field>
        )}

        <Field label="HAWB Prefix" required>
          <Input required placeholder="PREFIX" title="Optional letters in front of the number, e.g. HBL" maxLength={10} data-allow-text=""
            value={hawb.prefix} onChange={(event) => hawb.setPrefix(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} />
        </Field>
        <Field label="HAWB Starting No" required>
          <Input required placeholder="STARTING NO" value={hawb.startNo} onChange={(event) => hawb.setStartNo(event.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="HAWB Ending No">
          <Input readOnly placeholder="ENDING NO" title="Worked out from Starting No + No of HAWB" value={hawb.endNo} />
        </Field>
        <Field label="No of HAWB" required>
          <Input required placeholder="COUNT" maxLength={6} value={hawb.count} onChange={(event) => hawb.setCount(event.target.value.replace(/\D/g, ''))} />
        </Field>
      </FieldGrid>

      <StockButtons onSave={hawb.save} onClear={hawb.clear} changeStock={stock.changeStock} enteredBy={stock.enteredBy} enteredDate={stock.enteredDate} />
    </StockPanel>
  );
}
