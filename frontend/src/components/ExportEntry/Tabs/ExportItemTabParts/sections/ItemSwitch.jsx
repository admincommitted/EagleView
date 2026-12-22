import { useRef } from 'react';
import { cn } from '@/lib/utils';
import { Button, Field, Input } from '@/components/ui';

/**
 * One "[Y/N]" box of the item, as iCAFFE's Export item screen has them: the label with [Y/N] beside it and a one-letter
 * box. Only Y or N goes in. Leaving the box after it was turned to Y opens the details window (as iCAFFE does on blur);
 * Enter on a Y opens it again, and so does the small … button beside the box (it shows how many rows are kept).
 */
export default function ItemSwitch({ label, field, formData, handleFormChange, onOpen, count, labelWidth = '112px' }) {
  const isOn = String(formData[field] || 'N').toUpperCase() === 'Y';
  const turnedOn = useRef(false);

  const type = (event) => {
    const letter = event.target.value.slice(-1).toUpperCase();
    if (letter !== 'Y' && letter !== 'N') return;
    if (letter === 'Y' && !isOn) turnedOn.current = true;
    if (letter === 'N') turnedOn.current = false;
    handleFormChange(field, letter);
  };
  const leave = () => {
    if (turnedOn.current && onOpen) onOpen();
    turnedOn.current = false;
  };
  const keyDown = (event) => {
    if (event.key === 'Enter' && isOn && onOpen) {
      event.preventDefault();
      turnedOn.current = false;
      onOpen();
    }
  };

  return (
    <Field label={<span title={label}>{label} <span className="tw:font-normal tw:text-muted-foreground">[Y/N]</span></span>} labelWidth={labelWidth}>
      <Input
        data-allow-text=""
        aria-label={`${label} Y or N`}
        title={`${label}: type Y or N${onOpen ? ' - leaving a Y opens the details, Enter opens them again' : ''}`}
        className={cn('tw:w-9 tw:flex-none tw:text-center tw:font-bold tw:uppercase', isOn ? 'tw:border-success tw:bg-success/10 tw:text-success' : 'tw:text-muted-foreground')}
        value={isOn ? 'Y' : 'N'}
        onChange={type}
        onFocus={(event) => event.target.select()}
        onBlur={leave}
        onKeyDown={keyDown}
      />
      {onOpen && (
        <Button size="sm" variant="outline" tabIndex={-1} className="tw:h-[22px] tw:min-w-[26px] tw:flex-none tw:px-1.5 tw:font-extrabold tw:text-primary"
          title={`${label} details`} onClick={onOpen}>
          {count || '…'}
        </Button>
      )}
    </Field>
  );
}
