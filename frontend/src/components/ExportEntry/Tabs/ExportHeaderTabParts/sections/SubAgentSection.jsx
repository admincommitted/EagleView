import { Field, fieldGridClass, Input, Section, SelectBox } from '@/components/ui';
import { PartySelect } from '../helpers';

export default function SubAgentSection({ ctx }) {
  const { exportData, setExportData, setField, parties } = ctx;
  const subAgentFlag = exportData.subAgentFlag || 'Y';
  const flagBox = <SelectBox size="sm" className="tw:w-[56px]" options={['Y', 'N']} value={subAgentFlag} onValueChange={setField('subAgentFlag')} />;

  return (
    <Section title="SubAgent Details" actions={flagBox} bodyClassName={fieldGridClass()}>
      {subAgentFlag === 'Y' && (
        <>
          <Field label="SubAgent Name">
            <PartySelect type="SUBAGENT" parties={parties} exportData={exportData} setExportData={setExportData} />
          </Field>
          <Field label="SubAgent Address">
            <Input name="subagentAddress" readOnly title={exportData.subAgentAddress1 || undefined} value={exportData.subAgentAddress1 || ''} />
          </Field>
        </>
      )}
    </Section>
  );
}
