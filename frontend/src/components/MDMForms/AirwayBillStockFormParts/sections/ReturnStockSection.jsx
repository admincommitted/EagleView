import { Info, RefreshCw, Save, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, DateInput, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import { ButtonBar, StockPanel } from './stockParts';

const RETURN_ACTIONS = [{ value: 'VOID', label: 'Voided' }, { value: 'UNUSED', label: 'Unused' }];

const statusTone = (status) => {
  if (status === 'AVAILABLE') return 'tw:text-success';
  if (status === 'USED' || status === 'VOID') return 'tw:text-destructive';
  return 'tw:text-warning';
};

export default function ReturnStockSection({ stock }) {
  const { returning } = stock;

  return (
    <StockPanel title="Return Stock">
      <FieldGrid>
        <Field label="Return Date">
          <DateInput value={stock.stockDate} onValueChange={stock.setStockDate} />
        </Field>
        <Field label="Status" required>
          <SelectBox options={RETURN_ACTIONS} value={returning.action} onValueChange={returning.setAction} required />
        </Field>
        <Field label="AirWayBill No" required>
          <Input required placeholder="AWB NUMBER (11 DIGITS)" value={returning.awb} onChange={(event) => returning.changeAwb(event.target.value)} />
        </Field>
        <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-2 tw:pt-2">
          <Button variant="default" onClick={returning.verify}><Search /> Verify</Button>
          {returning.info && <span className={cn('tw:text-entry tw:font-bold', statusTone(returning.info.status))}>{returning.info.fullAwbNumber}: {returning.info.status}</span>}
        </div>
      </FieldGrid>

      <div className="tw:mt-3 tw:flex tw:flex-col tw:gap-1 tw:rounded-sm tw:border tw:border-primary/30 tw:bg-primary/10 tw:px-3 tw:py-2.5">
        <div className="tw:flex tw:items-center tw:gap-1.5 tw:text-entry tw:font-bold tw:text-head"><Info className="tw:size-3.5" /> Important Stock Rule:</div>
        <div className="tw:pl-5 tw:text-[11px] tw:leading-normal tw:text-head">
          <span className="tw:font-semibold">• Unused (Unallocate):</span> Makes the AWB <b className="tw:text-success">AVAILABLE</b> again for reuse.<br />
          <span className="tw:font-semibold">• Voided:</span> Permanently cancels the AWB. It will <b className="tw:text-destructive">NEVER</b> be available for reuse.
        </div>
      </div>

      <ButtonBar>
        <Button variant="success" size="lg" onClick={returning.save}><Save /> Return Stock</Button>
        <Button variant="default" size="lg" onClick={returning.clear}><RefreshCw /> Clear</Button>
      </ButtonBar>
    </StockPanel>
  );
}
