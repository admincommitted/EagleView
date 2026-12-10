import { Info } from 'lucide-react';
import { Button, Field, Input, notePopupFlag, openPopupOnTab, rearmPopupFlag } from '@/components/ui';

// the ⓘ beside a box: a mouse click opens the window; it is no Tab stop (Tab / Enter on the box itself opens it)
export function OpenPopupButton({ onClick, title = 'Open the details window' }) {
  return (
    <Button variant="ghost" size="icon-sm" tabIndex={-1} title={title} aria-label={title} onClick={onClick}>
      <Info />
    </Button>
  );
}

/**
 * A flag box of the item form. It is uncontrolled on purpose: SAVE / MODIFY read it from the form by its name and
 * the popups write 'Y' straight into it. Typing Y opens the popup; Tab (or Enter) on a box that says Y opens it too,
 * once - after the popup was shown, Tab moves on to the next box; a click on the box (or Tab / Shift+Tab back into
 * it) lets Tab open it again.
 */
export default function PopupFlagField({ label, note, name, defaultValue, onOpen, required, half, className }) {
  const openOnY = (event) => {
    if (event.target.value.toUpperCase() === 'Y') onOpen();
    notePopupFlag(event.target);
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
        onChange={onOpen ? openOnY : undefined} onKeyDown={onOpen ? (event) => openPopupOnTab(event, onOpen) : undefined}
        onFocus={onOpen ? rearmPopupFlag : undefined} onMouseDown={onOpen ? rearmPopupFlag : undefined} />
      {onOpen && <OpenPopupButton onClick={onOpen} />}
    </Field>
  );
}
