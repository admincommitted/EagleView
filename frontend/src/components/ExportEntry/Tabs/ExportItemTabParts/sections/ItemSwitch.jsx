import { cn } from '@/lib/utils';
import { Button, Field, Input } from '@/components/ui';

/**
 * One "[Y/N]" box of the item, as iCAFFE's Export item screen has them: the label with [Y/N] beside it and a one-letter
 * box. Only Y or N goes in. Y opens the details window at once, without leaving the box first; Y or Enter on a Y opens it
 * again, and so does the small … button beside the box (it shows how many rows are kept).
 */
export default function ItemSwitch({ label, field, formData, handleFormChange, onOpen, count, labelWidth = '112px' }) {
  const isOn = String(formData[field] || 'N').toUpperCase() === 'Y';

  const answer = (letter) => {
    handleFormChange(field, letter);
    if (letter === 'Y') onOpen?.();
  };
  // the key itself answers: a Y typed over a Y changes no text, but it must open the window as well
  const keyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const letter = event.key.toUpperCase();
    if (letter === 'Y' || letter === 'N') {
      event.preventDefault();
      if (!event.repeat) answer(letter);
    } else if (event.key === 'Enter' && isOn && onOpen) {
      event.preventDefault();
      onOpen();
    }
  };
  // a phone keyboard sends no key, only the new text
  const type = (event) => {
    const letter = event.target.value.slice(-1).toUpperCase();
    if (letter === 'Y' || letter === 'N') answer(letter);
  };

  return (
    <Field label={<span title={label}>{label} <span className="tw:font-normal tw:text-muted-foreground">[Y/N]</span></span>} labelWidth={labelWidth}>
      <Input
        data-allow-text=""
        aria-label={`${label} Y or N`}
        title={`${label}: type Y or N${onOpen ? ' - Y opens the details' : ''}`}
        className={cn('tw:w-9 tw:flex-none tw:text-center tw:font-bold tw:uppercase', isOn ? 'tw:border-success tw:bg-success/10 tw:text-success' : 'tw:text-muted-foreground')}
        value={isOn ? 'Y' : 'N'}
        onChange={type}
        onFocus={(event) => event.target.select()}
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
