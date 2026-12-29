import { useState } from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { asList } from '@/utils/asList';
import { isBlankStatement, STATEMENT_FOR, statementLevelOf, statementProblem } from '@/utils/exportItemForm';
import { schemeCodeOf } from '@/utils/exportSchemeParts';
import { withClaimStatements } from '@/utils/itemWindowRules';
import { Button, ComboInput, DataTable, Field, Input, Modal, SelectBox } from '@/components/ui';
import { SB_STATEMENT_CODES, SB_STATEMENT_TYPES } from '../swCodes';

const NOT_CHOSEN = 'Select';
const EMPTY_STATEMENT = { typeCode: NOT_CHOSEN, statementCode: NOT_CHOSEN, text: '', statementFor: 'I' };
const TYPE_OPTIONS = [NOT_CHOSEN, ...SB_STATEMENT_TYPES.map(([value, label]) => ({ value, label }))];
const FOR_OPTIONS = STATEMENT_FOR.map(([value, label]) => ({ value, label }));
const FOR_NAMES = { SB: 'SB', INVOICE: 'Invoice', ITEM: 'Item' };
// the choice the list shows for a statement: one saved without it is a statement of the item
const forChoiceOf = (statementFor) => (STATEMENT_FOR.some(([value]) => value === statementFor) ? statementFor : 'I');
const CODE_OPTIONS = SB_STATEMENT_CODES.map(([value, label]) => ({ value, label }));

// mounted while the window is open: OK keeps the list, CANCEL leaves the item's statements as they were. The list
// opens with the claim of the item already in it (RD001 for RoDTEP Y, RS001 for a RoSCTL reward item), as iCAFFE's does
export default function SwStatementModal({ ctx }) {
  const { formData, handleFormChange, setIsSwStatementModalOpen } = ctx;
  const [draft, setDraftRow] = useState(EMPTY_STATEMENT);
  const [statements, setStatements] = useState(() => withClaimStatements(asList(formData.swStatements), {
    rodtep: formData.rodtep, schemeCode: schemeCodeOf(formData.scheme), reward: formData.reward,
  }));
  const setDraft = (key, value) => setDraftRow((previous) => ({ ...previous, [key]: value }));
  const close = () => setIsSwStatementModalOpen(false);

  const addStatement = () => {
    const problem = statementProblem(draft, statements);
    if (problem) {
      toast.error(problem);
      return;
    }
    setStatements([...statements, { ...draft, id: Date.now() }]);
    setDraftRow(EMPTY_STATEMENT);
  };
  const removeStatement = (statement) => setStatements((previous) => previous.filter((other) => other !== statement));
  const editStatement = (statement) => {
    if (!isBlankStatement(draft)) {
      toast.error('Press ADD for the statement being typed first');
      return;
    }
    setDraftRow({ ...EMPTY_STATEMENT, ...statement });
    removeStatement(statement);
  };
  const confirm = () => {
    if (!isBlankStatement(draft)) {
      toast.error('Press ADD for the statement being typed first');
      return;
    }
    handleFormChange('swStatements', statements);
    close();
  };

  const columns = [
    {
      key: 'edit', header: 'Edit', width: 40, align: 'center',
      cell: (statement) => (
        <Button variant="ghost" size="icon-sm" title="Edit" aria-label="Edit statement" onClick={() => editStatement(statement)}><Edit2 /></Button>
      ),
    },
    {
      key: 'remove', header: 'Remove', width: 50, align: 'center',
      cell: (statement) => <Button variant="ghost" size="icon-sm" className="tw:text-destructive" title="Remove" aria-label="Remove statement" onClick={() => removeStatement(statement)}><Trash2 /></Button>,
    },
    { key: 'statementFor', header: 'Statement For', cell: (statement) => FOR_NAMES[statementLevelOf(statement.statementFor)] },
    { key: 'typeCode', header: 'Type Code' },
    { key: 'statementCode', header: 'Statement Code' },
    { key: 'text', header: 'Statement Text', className: 'tw:whitespace-normal' },
  ];

  return (
    <Modal
      open title="Single Window Statement" width={700} onClose={close} closeOnOutside={false}
      footer={<><Button variant="default" onClick={confirm}>OK</Button><Button onClick={close}>CANCEL</Button></>}
    >
      <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-[1fr_1fr_2fr_1fr]">
        <Field label="Type Code" layout="col">
          <SelectBox options={TYPE_OPTIONS} value={draft.typeCode || NOT_CHOSEN} onValueChange={(type) => setDraft('typeCode', type)} />
        </Field>
        <Field label="Statement Code" layout="col">
          <ComboInput upper maxLength={7} placeholder="e.g. RD001" options={CODE_OPTIONS}
            value={draft.statementCode && draft.statementCode !== NOT_CHOSEN ? draft.statementCode : ''}
            onValueChange={(code) => setDraft('statementCode', code.toUpperCase().replace(/\s/g, ''))} />
        </Field>
        <Field label="Statement Text" layout="col">
          <Input data-allow-text="" value={draft.text || ''} onChange={(event) => setDraft('text', event.target.value)} />
        </Field>
        <Field label="Statement For" layout="col">
          <SelectBox options={FOR_OPTIONS} value={forChoiceOf(draft.statementFor)} onValueChange={(choice) => setDraft('statementFor', choice)} />
        </Field>
      </div>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
        <Button variant="default" onClick={addStatement}>ADD</Button>
        <span className="tw:text-[11px] tw:text-muted-foreground">Statement For: Item goes with this item, Invoice with its invoice, SB with the whole Shipping Bill (written once).</span>
      </div>
      <DataTable columns={columns} rows={statements} rowKey={(statement, index) => statement.id ?? index} emptyText="No statement yet"
        containerClassName="tw:min-h-[150px] tw:max-h-[200px] tw:rounded-sm tw:border tw:border-border" />
    </Modal>
  );
}
