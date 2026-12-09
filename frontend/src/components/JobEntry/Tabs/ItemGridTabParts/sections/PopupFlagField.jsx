import { Info } from 'lucide-react';
import { Button, Field, Input } from '@/components/ui';

export function OpenPopupButton({ onClick, title = 'Open the details window' }) {
  return (
    <Button variant="ghost" size="icon-sm" title={title} aria-label={title} onClick={onClick}>
      <Info />
    </Button>
  );
}

/**
 * A flag box of the item form. It is uncontrolled on purpose: SAVE / MODIFY read it from the form by its name and
 * the popups write 'Y' straight into it. Typing Y opens the popup.
 */
export default function PopupFlagField({ label, note, name, defaultValue, onOpen, required, half, className }) {
  const openOnY = (event) => {
    if (event.target.value.toUpperCase() === 'Y') onOpen();
  };
  return (
    <Field
      label={label}
      required={required}
      half={half}
      className={className}
    >
      {/* the note (allowed codes) shows on hover: a narrow box has no room for it beside the label */}
      <Input name={name} defaultValue={defaultValue} required={required} data-allow-text="" title={note ? `${label} ${note}` : undefined}
        onChange={onOpen ? openOnY : undefined} />
      {onOpen && <OpenPopupButton onClick={onOpen} />}
    </Field>
  );
}
