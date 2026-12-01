import { RefreshCw, Save, Trash2 } from 'lucide-react';
import { Button, Field, FieldGrid, Input } from '@/components/ui';

export function StockPanel({ title, children }) {
  return (
    <div className="tw:flex tw:flex-col tw:overflow-hidden tw:rounded-md tw:border tw:border-border tw:bg-card">
      <div className="tw:border-b tw:border-l-[6px] tw:border-border tw:border-l-primary tw:bg-primary/10 tw:px-4 tw:py-1.5 tw:text-entry tw:font-bold tw:uppercase">{title}</div>
      <div className="tw:flex tw:flex-col tw:gap-2 tw:px-4 tw:py-3">{children}</div>
    </div>
  );
}

export function ButtonBar({ children }) {
  return <div className="tw:mt-3 tw:flex tw:flex-wrap tw:justify-center tw:gap-3 tw:border-t tw:border-border tw:pt-3">{children}</div>;
}

// Save / Delete / Clear / Void and who is entering the stock - the same on the AWB and HAWB tabs
export function StockButtons({ onSave, onClear, changeStock, enteredBy, enteredDate }) {
  return (
    <>
      <ButtonBar>
        <Button variant="success" size="lg" onClick={onSave}><Save /> Save</Button>
        <Button variant="destructive" size="lg" title="Deletes the selected AVAILABLE rows in Query Detail" onClick={() => changeStock('delete', 'Delete')}><Trash2 /> Delete</Button>
        <Button variant="default" size="lg" onClick={onClear}><RefreshCw /> Clear</Button>
        <Button variant="destructive" size="lg" title="Voids the selected rows in Query Detail" onClick={() => changeStock('void', 'Void')}>Void</Button>
      </ButtonBar>
      <FieldGrid>
        <Field label="Entered By"><Input readOnly value={enteredBy} /></Field>
        <Field label="Entered Date"><Input readOnly value={enteredDate} /></Field>
      </FieldGrid>
    </>
  );
}
