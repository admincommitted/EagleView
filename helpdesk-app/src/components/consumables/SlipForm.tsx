import { Building, MapPin, Plus, Save } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { DateField } from '@/components/common/DateField';
import { FieldPair } from '@/components/common/FilterPanel';
import { FormField } from '@/components/common/FormField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { NameField } from '@/components/common/NameField';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { SLIPS, type SlipKind } from '@/constants/consumables';
import { useBranchNames } from '@/hooks/useBranchNames';
import { useDepartmentNames } from '@/hooks/useDepartmentNames';
import { useSlipForm } from '@/hooks/useSlipForm';
import { rupees } from '@/lib/purchaseText';
import type { ConsumableItem, ConsumableStock } from '@/types/consumable';
import { SlipLineEditor } from './SlipLineEditor';

interface SlipFormProps {
  kind: SlipKind;
  items: ConsumableItem[];
  stock: ConsumableStock[];
}

/** The four slips: only the boxes that the kind needs. */
export function SlipForm({ kind, items, stock }: SlipFormProps) {
  const control = useSlipForm(kind, stock);
  const { fields, change, errors, lines } = control;
  const branchNames = useBranchNames();
  const departmentNames = useDepartmentNames();

  const branchField = (field: 'branch' | 'fromBranch' | 'toBranch', label: string) => (
    <NameField
      label={label}
      icon={MapPin}
      placeholder="Choose the branch"
      names={branchNames}
      value={fields[field]}
      error={errors[field]}
      onChange={(name) => change({ [field]: name })}
    />
  );

  return (
    <FormPage>
      <ScreenHeader title={SLIPS[kind].title} showBack />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <Text className="text-xs text-muted-foreground">{SLIPS[kind].hint}</Text>
        {kind === 'transfer' ? (
          <FieldPair>
            {branchField('fromBranch', 'From branch')}
            {branchField('toBranch', 'To branch')}
          </FieldPair>
        ) : (
          branchField('branch', 'Branch')
        )}
        <DateField label="Date" value={fields.date} onChange={(date) => change({ date })} isNeeded />
        {kind === 'in' && (
          <FieldPair>
            <TextField
              label="Vendor (optional)"
              placeholder="Shop or supplier"
              value={fields.vendorName}
              onChangeText={(vendorName) => change({ vendorName })}
            />
            <TextField
              label="Bill no. (optional)"
              value={fields.billNo}
              onChangeText={(billNo) => change({ billNo })}
            />
          </FieldPair>
        )}
        {kind === 'issue' && (
          <>
            <TextField
              label="Employee"
              placeholder="Name of the employee"
              value={fields.issuedTo}
              error={errors.issuedTo}
              onChangeText={(issuedTo) => change({ issuedTo })}
            />
            <NameField
              label="Department"
              icon={Building}
              placeholder="Choose or type the department"
              names={departmentNames}
              value={fields.department}
              onChange={(department) => change({ department })}
            />
            <TextField
              label="Purpose (optional)"
              value={fields.purpose}
              onChangeText={(purpose) => change({ purpose })}
            />
          </>
        )}
        {kind === 'adjust' && (
          <TextField
            label="Reason"
            placeholder="Monthly count, damaged, lost ..."
            value={fields.reason}
            error={errors.reason}
            onChangeText={(reason) => change({ reason })}
          />
        )}
        <FormField label={`Items (${lines.length})`}>
          {lines.map((line) => (
            <SlipLineEditor key={line.key} kind={kind} line={line} items={items} control={control} />
          ))}
          <Button icon={Plus} variant="secondary" size="sm" onPress={control.addLine}>
            <Text>Add item</Text>
          </Button>
        </FormField>
        {kind !== 'adjust' && (
          <FormField label="Remarks (optional)">
            <Textarea
              accessibilityLabel="Remarks"
              className="min-h-16"
              value={fields.remarks}
              onChangeText={(remarks) => change({ remarks })}
            />
          </FormField>
        )}
      </ScrollView>
      <FormFooter error={control.firstError}>
        <Button icon={Save} isLoading={control.isSaving} onPress={control.save}>
          <Text>{kind === 'in' ? `Save, total ${rupees(control.total)}` : 'Save'}</Text>
        </Button>
      </FormFooter>
    </FormPage>
  );
}
