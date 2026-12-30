import { useState } from 'react';
import { User, UserCheck } from 'lucide-react-native';
import { ChoiceField } from '@/components/common/ChoiceField';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PickerSheet } from '@/components/common/PickerSheet';
import { SelectField } from '@/components/common/SelectField';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { PRIORITY_OPTIONS, type TicketPriority } from '@/constants/tickets';
import type { TicketControl } from '@/hooks/useTicket';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { TicketDetail } from '@/types/helpdesk';

/** For the people who work on the ticket: who has it, how urgent it is and whose work it is. */
export function ManageTicket({ ticket, control }: { ticket: TicketDetail; control: TicketControl }) {
  const categories = useHelpdeskStore((state) => state.me?.categories);
  const [isPicking, setIsPicking] = useState(false);
  const [search, setSearch] = useState('');
  const [person, setPerson] = useState<TicketDetail['assignable'][number] | null>(null);
  const { change, assign } = ticket.actions;
  const isBusy = control.busyWith !== null;

  // a switched-off category stays in the list while the ticket is in it
  const categoryOptions = (categories ?? [])
    .filter((category) => category.isActive || category.id === ticket.categoryId)
    .map((category) => ({ value: String(category.id), label: `${category.type} / ${category.name}` }));
  const others = ticket.assignable.filter((user) => user.id !== ticket.assignedToId);
  const typed = search.trim().toLowerCase();

  const changePriority = (priority: TicketPriority) => {
    if (!isBusy && priority !== ticket.priority) void control.change({ priority });
  };
  const changeCategory = (categoryId: string) => {
    if (categoryId !== String(ticket.categoryId)) void control.change({ categoryId });
  };
  const choosePerson = (chosen: TicketDetail['assignable'][number]) => {
    setIsPicking(false);
    setSearch('');
    setPerson(chosen);
  };
  const give = async () => {
    if (person) await control.giveTo(person.id);
    setPerson(null);
  };

  return (
    <Card className="gap-2.5 px-3">
      {change && (
        <>
          <ChoiceField label="Priority" options={PRIORITY_OPTIONS} value={ticket.priority} onChange={changePriority} />
          <SelectField
            label="Category"
            placeholder="Choose the category"
            options={categoryOptions}
            value={String(ticket.categoryId)}
            onChange={changeCategory}
            disabled={isBusy}
          />
        </>
      )}
      {assign && others.length > 0 && (
        <Button icon={UserCheck} variant="secondary" size="sm" disabled={isBusy} onPress={() => setIsPicking(true)}>
          <Text>Give to someone</Text>
        </Button>
      )}
      {isPicking && (
        <PickerSheet
          title="Give the ticket to"
          icon={User}
          searchPlaceholder="Search a person"
          search={search}
          onSearch={setSearch}
          items={others.filter((user) => user.name.toLowerCase().includes(typed))}
          textOf={(user) => ({ name: user.name })}
          emptyText="Nobody matches"
          onChoose={choosePerson}
          onClose={() => setIsPicking(false)}
        />
      )}
      <ConfirmDialog
        isOpen={person !== null}
        title={`Give it to ${person?.name}?`}
        text="They and the person who raised the ticket are told."
        confirmLabel="Give"
        confirmIcon={UserCheck}
        confirmVariant="default"
        isBusy={control.busyWith === 'assign'}
        onConfirm={give}
        onCancel={() => setPerson(null)}
      />
    </Card>
  );
}
