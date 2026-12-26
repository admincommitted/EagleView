import { useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowUpDown, CheckCircle, Copy, Edit2, RefreshCw, Replace, Save, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import ActionButtonRow from '../../ExportInvoiceTabParts/sections/ActionButtonRow';
import DeleteItemsWindow from './DeleteItemsWindow';

export default function ItemActionsBar({ ctx }) {
  const {
    editing, formData, items, saveItem, modifyItem, deleteItem, deleteTickedItems, clearForm, arrangeSerials, duplicateItem, validateJob, setIsChangeCodeOpen,
  } = ctx;
  const [isDeleteListOpen, setIsDeleteListOpen] = useState(false);
  const openDeleteList = () => ((items || []).length ? setIsDeleteListOpen(true) : toast.error('No items'));
  const buttons = [
    {
      label: 'Save', icon: Save, group: 'main', onClick: saveItem,
      title: editing ? 'An item is open: Save updates it (as Modify). For a new item press Add Item first.' : 'Add this item',
    },
    { label: 'Modify', icon: Edit2, group: 'main', tone: 'warning', onClick: modifyItem, title: 'Put the changes into the item open in the form' },
    { label: 'Clear', icon: RefreshCw, onClick: () => clearForm(formData.invSr), title: 'Empty the form for a new item' },
    { label: 'Duplicate Item', icon: Copy, tone: 'success', onClick: duplicateItem, title: 'Copy the open item as a new item' },
    { label: 'Arrange Item Serial No', icon: ArrowUpDown, onClick: arrangeSerials, title: 'Number the items of each invoice 1, 2, 3 ...' },
    { label: 'Change Scheme/RITC Code', icon: Replace, onClick: () => setIsChangeCodeOpen(true), title: 'Put a new scheme code or RITC on several items of this invoice at once' },
    { label: 'Validate Job', icon: CheckCircle, group: 'check', tone: 'success', onClick: validateJob, title: 'Check the job against the ICEGATE rules' },
    { label: 'Delete', icon: X, group: 'danger', onClick: deleteItem, title: 'Delete the item open in the form' },
    { label: 'Delete Multiple Item', icon: X, group: 'danger', onClick: openDeleteList, title: 'Tick the items to delete in a list of all items' },
  ];
  return (
    <>
      {isDeleteListOpen && (
        <DeleteItemsWindow items={items || []} onClose={() => setIsDeleteListOpen(false)}
          onDelete={async (ticked) => { if (await deleteTickedItems(ticked)) setIsDeleteListOpen(false); }} />
      )}
      <ItemButtons ctx={ctx} buttons={buttons} />
    </>
  );
}

function ItemButtons({ ctx, buttons }) {
  const { editing, formData } = ctx;
  return (
    <ActionButtonRow buttons={buttons} className="tw:sticky tw:bottom-0 tw:z-50 tw:border-t tw:border-border tw:bg-page tw:pr-20">
      <span className={cn('tw:mr-1 tw:rounded-full tw:border tw:px-2 tw:py-0.5 tw:text-[11px] tw:font-semibold',
        editing ? 'tw:border-warning/40 tw:bg-warning/10 tw:text-warning' : 'tw:border-success/40 tw:bg-success/10 tw:text-success')}>
        {editing ? `Editing item ${formData.itemSr || ''} - Save / Modify keep the changes (Add Item for a new one)` : 'New item - Save adds it'}
      </span>
    </ActionButtonRow>
  );
}
