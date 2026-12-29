import { useState } from 'react';
import { Field, Input, Section, SelectBox } from '@/components/ui';
import { isF7, partyAddressRows, partyOf, subAgentAddressText } from '@/utils/f7Lookups';
import LookupWindow from '../../../LookupWindow';
import { PartySelect } from '../helpers';
import { FIELD_ROW, LEFT_LABEL, RIGHT_LABEL } from '../headerLists';

// iCAFFE's list behind F7 on SubAgent Address: AddressID, SubAgent Address, Party GSTIN
const ADDRESS_COLUMNS = [
  { key: 'branchSrNo', header: 'ADDRESS ID', align: 'center', width: 90 },
  { key: 'address', header: 'SUBAGENT ADDRESS', className: 'tw:whitespace-normal' },
  { key: 'gstin', header: 'PARTY GSTIN', width: 150 },
];

export default function SubAgentSection({ ctx }) {
  const { exportData, setExportData, setField, parties } = ctx;
  const [isAddressListOpen, setIsAddressListOpen] = useState(false);
  const subAgentFlag = exportData.subAgentFlag || 'Y';
  const flagBox = <SelectBox size="sm" className="tw:w-[56px]" options={['Y', 'N']} value={subAgentFlag} onValueChange={setField('subAgentFlag')} />;
  // F7 on SubAgent Address, as on iCAFFE: the addresses of the sub agent chosen in the name box
  const subAgent = partyOf(parties, { id: exportData.subAgentId, name: exportData.subAgentName });
  const addressRows = partyAddressRows(subAgent).map((row) => ({ ...row, address: subAgentAddressText(row) }));
  const openAddressList = (event) => {
    if (!isF7(event)) return;
    event.preventDefault();
    setIsAddressListOpen(true);
  };
  const pickAddress = (row) => {
    setExportData((previous) => ({ ...previous, subAgentAddress1: row.address }));
    setIsAddressListOpen(false);
  };

  return (
    <Section variant="panel" title="SubAgent Details" actions={flagBox}>
      {subAgentFlag === 'Y' && (
        <div className={FIELD_ROW}>
          <Field label="SubAgent Name" labelWidth={LEFT_LABEL} className="tw:flex-1">
            <PartySelect type="SUBAGENT" parties={parties} exportData={exportData} setExportData={setExportData} />
          </Field>
          <Field label="SubAgent Address" labelWidth={RIGHT_LABEL} className="tw:flex-1">
            <Input name="subagentAddress" readOnly title="F7: the addresses of this sub agent in the Party Master" value={exportData.subAgentAddress1 || ''} onKeyDown={openAddressList} />
          </Field>
        </div>
      )}
      <LookupWindow open={isAddressListOpen} title="SubAgent Address" columns={ADDRESS_COLUMNS} rows={addressRows} onPick={pickAddress} onClose={() => setIsAddressListOpen(false)}
        emptyText={subAgent ? 'This sub agent has no address in the Party Master.' : 'Pick the sub agent in SubAgent Name first.'} />
    </Section>
  );
}
