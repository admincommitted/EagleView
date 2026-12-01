import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Card, CardContent, CardHeader, CardTitle, ComboInput, DateInput, Field, fieldGridClass, Input, SelectBox } from '@/components/ui';
import { DATE_TYPE_OPTIONS, DOCUMENT_TYPE_OPTIONS, STATUS_OPTIONS } from './trackConfig';

export default function TrackFilters({ filters, setFilter, pickLists, onSearch, onClear }) {
  const field = (key) => ({ value: filters[key], onValueChange: (value) => setFilter(key, value) });
  const airportField = (key) => ({ ...field(key), options: pickLists.airports, maxLength: 3 });

  return (
    <Card>
      <CardHeader className="tw:border-b tw:border-border tw:py-2">
        <CardTitle className="tw:text-[15px] tw:uppercase">SEARCH CRITERIA</CardTitle>
      </CardHeader>
      <CardContent className={cn(fieldGridClass(), 'tw:px-4 tw:pt-1')}>
        <Field label="DOCUMENT TYPE"><SelectBox {...field('documentType')} options={DOCUMENT_TYPE_OPTIONS} /></Field>
        <Field label="AIRLINE NAME"><ComboInput {...field('airline')} options={pickLists.airlines} /></Field>
        <Field label="AWB / HAWB NUMBER"><ComboInput {...field('awbNumber')} options={pickLists.awbNumbers} /></Field>
        <Field label="STATUS"><SelectBox {...field('status')} options={STATUS_OPTIONS} /></Field>
        <Field label="ORIGIN"><ComboInput {...airportField('origin')} /></Field>
        <Field label="DESTINATION"><ComboInput {...airportField('destination')} /></Field>
        <Field label="SHIPPER / CONSIGNEE">
          <Input
            data-allow-text
            value={filters.shipper}
            placeholder="Name contains"
            onChange={(event) => setFilter('shipper', event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && onSearch()}
          />
        </Field>
        <Field label="DATE TYPE"><SelectBox {...field('dateType')} options={DATE_TYPE_OPTIONS} /></Field>
        <Field label="FROM DATE"><DateInput {...field('fromDate')} /></Field>
        <Field label="TO DATE"><DateInput {...field('toDate')} /></Field>
        <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
          <Button variant="destructive" onClick={onClear}>CLEAR</Button>
          <Button variant="default" onClick={onSearch}><Search /> SEARCH</Button>
        </div>
      </CardContent>
    </Card>
  );
}
