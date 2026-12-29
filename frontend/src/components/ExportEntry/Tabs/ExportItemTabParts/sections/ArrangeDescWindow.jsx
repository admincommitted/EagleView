import { useState } from 'react';
import { Button, Modal, Textarea } from '@/components/ui';
import { ARRANGED_TEXT_LENGTH, ITEM_DESCRIPTION_LENGTH, arrangeItemDescription } from '@/utils/exportItemForm';

// iCAFFE's "Arrange Item Desc" on the Items tab: a long description is typed or pasted as one text and cut for the
// item. What fits the Shipping Bill (120 characters) becomes the Description; the rest is kept for the checklist only.
export default function ArrangeDescWindow({ formData, onArranged, onClose }) {
  const [typed, setTyped] = useState(formData.desc ?? '');
  const { desc, chkDesc } = arrangeItemDescription(typed);
  const arrange = () => {
    // the checklist line is replaced only when this text spills over: a note typed there by hand is not wiped
    onArranged(chkDesc ? { desc, chkDesc } : { desc });
    onClose();
  };
  return (
    <Modal
      open title="Arrange Item Desc" width={620} closeOnOutside={false} onClose={onClose} onOk={arrange}
      description={`The first ${ITEM_DESCRIPTION_LENGTH} characters go to customs as the Description; whatever comes after them is printed on the checklist only.`}
      footer={(
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="default" onClick={arrange}>OK</Button>
        </>
      )}
    >
      <Textarea autoFocus data-allow-text="" rows={4} maxLength={ARRANGED_TEXT_LENGTH} value={typed} onChange={(event) => setTyped(event.target.value)} />
      <div className="tw:text-right tw:text-[11px] tw:text-muted-foreground">{typed.length} / {ARRANGED_TEXT_LENGTH}</div>
      <div className="tw:rounded-sm tw:border tw:border-border tw:px-2 tw:py-1.5 tw:text-[12px] tw:break-all">
        <div><span className="tw:font-semibold">Description ({desc.length}):</span> {desc || '-'}</div>
        <div><span className="tw:font-semibold">Checklist only:</span> {chkDesc || '-'}</div>
      </div>
    </Modal>
  );
}
