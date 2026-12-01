import { Button, Modal } from '@/components/ui';

/** Frame of the small AWB windows: the ui Modal with a status text on the left of the footer and Close on the right. */
export default function ModalFrame({ title, width = 560, onClose, children, footer, open = true }) {
  const actions = (
    <>
      <span className="tw:mr-auto tw:text-[11px] tw:text-muted-foreground">{footer}</span>
      <Button onClick={onClose}>Close</Button>
    </>
  );
  return (
    <Modal open={open} onClose={onClose} title={title} width={width} closeOnOutside={false} footer={actions}>
      {children}
    </Modal>
  );
}

export function FormError({ children }) {
  return children ? <div className="tw:text-[11px] tw:text-destructive">{children}</div> : null;
}

// the boxes of a new line (above its grid) sit on the field grid inside this frame
export const ENTRY_BOX = 'tw:rounded-sm tw:border tw:border-border tw:bg-page tw:p-2';
// a button on a line of boxes: its own grid cell, lined up with the boxes under their floating labels
export const BUTTON_CELL = 'tw:flex tw:items-end tw:gap-2 tw:pt-2';
export const GRID_BOX = 'tw:max-h-[240px] tw:rounded-sm tw:border tw:border-border';
