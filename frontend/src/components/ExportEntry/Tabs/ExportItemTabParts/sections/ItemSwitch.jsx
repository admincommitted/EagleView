import { useRef } from 'react';
import { cn } from '@/lib/utils';
import { Button, focusFromPopup } from '@/components/ui';

/**
 * A Y/N switch of the item with its details window. Keyboard: Tab to it, then Y / N, Space switches, Enter opens the
 * details window. Switching to Y opens the window too; Tab out of a Y switch opens it once (after that Tab moves on;
 * coming back to the switch - a click, Tab / Shift+Tab into it - lets Tab open it again).
 */
export default function ItemSwitch({ label, field, formData, handleFormChange, onOpen, count }) {
  const isOn = String(formData[field] || 'N').toUpperCase() === 'Y';
  const shown = useRef(false);
  const setSwitch = (answer) => {
    shown.current = answer === 'Y' && Boolean(onOpen);
    handleFormChange(field, answer);
    if (answer === 'Y' && onOpen) onOpen();
  };
  const rearm = (event) => {
    if (event.type === 'focus' && focusFromPopup(event)) return;
    shown.current = false;
  };
  const handleKeyDown = (event) => {
    const key = event.key.toUpperCase();
    if (key === 'Y' || key === 'N') {
      event.preventDefault();
      if ((key === 'Y') !== isOn) setSwitch(key);
    } else if (event.key === 'Tab' && !event.shiftKey && onOpen && isOn && !shown.current) {
      event.preventDefault();
      shown.current = true;
      onOpen();
    } else if (event.key === 'Enter' && onOpen && isOn) {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <span className={cn('tw:flex tw:h-[26px] tw:min-w-0 tw:items-center tw:gap-1 tw:rounded-full tw:px-1', isOn && 'tw:bg-success/10')}>
      <Button
        size="sm"
        variant={isOn ? 'default' : 'secondary'}
        className={cn('tw:h-5 tw:rounded-full tw:px-2 tw:text-[10.5px] tw:font-extrabold', isOn && 'tw:border-success tw:bg-success tw:hover:bg-success/85')}
        title={`${label}: ${isOn ? 'Yes' : 'No'} - Y / N keys, Space switches${onOpen ? ', Enter opens the details' : ''}`}
        onClick={() => setSwitch(isOn ? 'N' : 'Y')}
        onKeyDown={handleKeyDown}
        onFocus={rearm}
        onMouseDown={rearm}
      >
        <span className="tw:size-1.5 tw:rounded-full tw:bg-current tw:opacity-70" />
        {isOn ? 'Y' : 'N'}
      </Button>
      <span className="tw:whitespace-nowrap tw:pr-0.5 tw:text-[11px] tw:font-semibold tw:text-foreground">{label}</span>
      {onOpen && (
        <Button size="sm" variant="outline" tabIndex={-1} className="tw:h-5 tw:min-w-[22px] tw:rounded-full tw:px-1.5 tw:font-extrabold tw:text-primary" title={`${label} details`} onClick={onOpen}>
          {count || '…'}
        </Button>
      )}
    </span>
  );
}
