import { Field, Input, Section, SelectBox } from '@/components/ui';
import { PartySelect } from '../helpers';

export default function SubAgentSection({ ctx }) {
  const { exportData, setExportData, setField, parties } = ctx;
  const subAgentFlag = exportData.subAgentFlag || 'Y';
  const flagBox = <SelectBox size="sm" className="tw:w-[56px]" options={['Y', 'N']} value={subAgentFlag} onValueChange={setField('subAgentFlag')} />;

  return (
    <Section title="SubAgent Details" actions={flagBox} bodyClassName="tw:grid tw:grid-cols-1 tw:items-start tw:gap-x-1.5 tw:gap-y-1.5 tw:sm:grid-cols-2">
      {subAgentFlag === 'Y' && (
        <>
          <Field label="SubAgent Name">
            <PartySelect type="SUBAGENT" parties={parties} exportData={exportData} setExportData={setExportData} />
          </Field>
          <Field label="SubAgent Address">
            <Input name="subagentAddress" readOnly value={exportData.subAgentAddress1 || ''} />
          </Field>
        </>
      )}
    </Section>
  );
}
