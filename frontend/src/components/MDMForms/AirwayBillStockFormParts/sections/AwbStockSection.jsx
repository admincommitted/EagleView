import { useState } from 'react';
import { DateInput, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import CustomAutocomplete from '../../../CustomAutocomplete';
import { StockButtons, StockPanel } from './stockParts';

const PARTY_TYPES = ['Select', 'Airline', 'IATA'];
const NO_ADDRESSES = [];

export default function AwbStockSection({ stock }) {
  const { awb, query } = stock;
  const [airlineAddress, setAirlineAddress] = useState('');
  const [iataAddress, setIataAddress] = useState('');
  const showsAirline = awb.partyType === 'Airline' || awb.partyType === 'IATA';

  return (
    <StockPanel title="AirWayBill Stock">
      <FieldGrid>
        <Field label="Party Type" required>
          <SelectBox options={PARTY_TYPES} value={awb.partyType} onValueChange={awb.setPartyType} required />
        </Field>
        <Field label="Stock Date">
          <DateInput value={query.fromDate} onValueChange={query.setFromDate} />
        </Field>

        {showsAirline && (
          <>
            <Field label="AirLine" required>
              <CustomAutocomplete staticData={stock.airlineOptions} placeholder="SEARCH & SELECT AIRLINE..." onSelect={awb.pickAirline} />
            </Field>
            <Field label="AirLine Address">
              <SelectBox options={NO_ADDRESSES} value={airlineAddress} onValueChange={setAirlineAddress} placeholder="Select Address" />
            </Field>
          </>
        )}

        {awb.partyType === 'IATA' && (
          <>
            <Field label="IATA" required>
              <CustomAutocomplete staticData={stock.agentOptions} placeholder="SEARCH & SELECT IATA AGENT..." />
            </Field>
            <Field label="IATA Address">
              <SelectBox options={NO_ADDRESSES} value={iataAddress} onValueChange={setIataAddress} placeholder="Select Address" />
            </Field>
          </>
        )}

        <Field label="AWB Prefix (3 Digit)" required>
          <Input required placeholder="3 DIGIT" maxLength={3} value={awb.prefix3} onChange={(event) => awb.setPrefix3(event.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="AWB First 4 Digits" required>
          <Input required placeholder="FIRST 4 DIG" maxLength={4} value={awb.first4} onChange={(event) => awb.changeRun('first4', event.target.value)} />
        </Field>
        <Field label="AWB Last 4 Digits" required>
          <Input required placeholder="LAST 4 DIG" maxLength={4} value={awb.last4} onChange={(event) => awb.changeRun('last4', event.target.value)} />
        </Field>
        <Field label="No of AWB" required>
          <Input required placeholder="NO OF" value={awb.count} onChange={(event) => awb.changeRun('count', event.target.value)} />
        </Field>
        <Field label="Last Stock Seq.No">
          <Input readOnly placeholder="LAST STOCK SEQ.NO" value={awb.lastSeqNo} />
        </Field>
      </FieldGrid>

      <StockButtons onSave={awb.save} onClear={awb.clear} changeStock={stock.changeStock} enteredBy={stock.enteredBy} enteredDate={stock.enteredDate} />
    </StockPanel>
  );
}
