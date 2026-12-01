import { useState } from 'react';
import { DateInput, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import { ButtonBar, StockPanel } from './stockParts';

const SUB_AGENTS = ['Select', 'AGENT A', 'AGENT B'];
const ISSUERS = ['Select'];

// a layout only: nothing on this tab is saved yet
export default function IssueStockSection({ stock }) {
  const [subAgent, setSubAgent] = useState('Select');
  const [issuer, setIssuer] = useState('Select');

  return (
    <StockPanel title="Issue Stock to SubAgent">
      <FieldGrid>
        <Field label="Sub Agent" required>
          <SelectBox options={SUB_AGENTS} value={subAgent} onValueChange={setSubAgent} required />
        </Field>
        <Field label="Issue Date">
          <DateInput value={stock.stockDate} onValueChange={stock.setStockDate} />
        </Field>
        <Field label="Airline/IATA">
          <SelectBox options={ISSUERS} value={issuer} onValueChange={setIssuer} />
        </Field>
        <Field label="AWB Starting No" required>
          <Input required placeholder="STARTING NO" />
        </Field>
        <Field label="AWB Ending No" required>
          <Input required placeholder="ENDING NO" />
        </Field>
        <Field label="Total Count" required>
          <Input required placeholder="QTY" />
        </Field>
      </FieldGrid>
      <ButtonBar>
        <span className="tw:text-entry tw:font-semibold tw:text-warning">Issuing stock to a sub-agent is not available yet (nothing is saved from this tab).</span>
      </ButtonBar>
    </StockPanel>
  );
}
