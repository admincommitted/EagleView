import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FormField } from '@/components/common/FormField';
import { Textarea } from '@/components/ui/textarea';
import type { TicketControl } from '@/hooks/useTicket';
import type { TicketMove } from '@/lib/ticketText';

interface MoveDialogProps {
  move: TicketMove;
  control: TicketControl;
  onClose: () => void;
}

/** Asks for the note of a status change: what was done, what it waits for, why it is opened again. */
export function MoveDialog({ move, control, onClose }: MoveDialogProps) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const { dialog } = move;
  if (!dialog) return null;

  const confirm = async () => {
    if (dialog.noteNeeded && !note.trim()) {
      setError(dialog.noteNeeded);
      return;
    }
    if (await control.move(move.status, note)) onClose();
  };
  const changeNote = (text: string) => {
    setNote(text);
    setError('');
  };

  return (
    <ConfirmDialog
      isOpen
      title={dialog.title}
      text={dialog.text}
      confirmLabel={dialog.confirmLabel}
      confirmIcon={move.icon}
      confirmVariant="default"
      isBusy={control.busyWith === 'move'}
      onConfirm={confirm}
      onCancel={onClose}
    >
      <FormField label={dialog.noteLabel} error={error}>
        {/* no value: the dialog is drawn a moment later than the typing, and a set value would jump */}
        <Textarea accessibilityLabel={dialog.noteLabel} autoCapitalize="characters" onChangeText={changeNote} />
      </FormField>
    </ConfirmDialog>
  );
}
