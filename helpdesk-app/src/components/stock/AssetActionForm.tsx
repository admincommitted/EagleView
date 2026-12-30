import { Building, MapPin } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { DateField } from '@/components/common/DateField';
import { FilesField } from '@/components/common/FilesField';
import { FormField } from '@/components/common/FormField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { NameField } from '@/components/common/NameField';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { TitledCard } from '@/components/common/TitledCard';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import type { AssetActionField, AssetActionKind } from '@/constants/assetActions';
import { useAssetAction } from '@/hooks/useAssetAction';
import { amountText, dayText, holderText, tagOf } from '@/lib/assetText';
import type { Asset, Employee } from '@/types/asset';
import { EmployeeField } from './EmployeeField';

const NAMES_SHOWN = 4;

interface AssetActionFormProps {
  kind: AssetActionKind;
  /** the ones it is done on */
  assets: Asset[];
  allAssets: Asset[];
  /** how many of the chosen ones it can not be done on */
  leftOut: number;
  employees: Employee[];
  departmentNames: string[];
  branchNames: string[];
}

/** Gives, takes back, repairs, moves ... one asset or several: only the boxes the action needs. */
export function AssetActionForm({
  kind,
  assets,
  allAssets,
  leftOut,
  employees,
  departmentNames,
  branchNames,
}: AssetActionFormProps) {
  const control = useAssetAction(kind, assets, allAssets, employees);
  const { action, draft, change, errors, picker, poAssets, billAssets } = control;
  const has = (field: AssetActionField) => action.fields.includes(field);
  const [first] = assets;
  const typedHolder = has('userId') && assets.length === 1 && !first.assignedUserId ? first.assignedTo : null;
  const oldBills = kind === 'bill' ? billAssets.filter((asset) => asset.billUrl).length : 0;

  return (
    <FormPage>
      <ScreenHeader title={action.title} showBack />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <TitledCard title={assets.length === 1 ? 'Asset' : `${assets.length} assets`}>
          {assets.slice(0, NAMES_SHOWN).map((asset) => (
            <Text key={asset.id} numberOfLines={1} className="text-[13px] font-medium">
              <Text className="text-[13px] font-semibold text-primary">{tagOf(asset)}</Text> {asset.assetName}
            </Text>
          ))}
          {assets.length > NAMES_SHOWN && (
            <Text className="text-xs text-muted-foreground">and {assets.length - NAMES_SHOWN} more</Text>
          )}
          {assets.length === 1 && holderText(first) !== '' && (
            <Text className="text-xs text-muted-foreground">Now with {holderText(first)}</Text>
          )}
          {kind === 'repairBack' && first.repair && (
            <Text className="text-xs text-muted-foreground">
              Sent to {first.repair.vendorName} on {dayText(first.repair.sentDate)} for: {first.repair.problem}
            </Text>
          )}
          {leftOut > 0 && (
            <Text className="text-xs text-destructive">
              {leftOut} of the ticked ones left out: this can not be done on them now
            </Text>
          )}
        </TitledCard>

        {has('userId') && (
          <EmployeeField
            userId={draft.userId}
            employees={employees}
            error={errors.userId}
            onChange={control.chooseEmployee}
          />
        )}
        {Boolean(typedHolder) && !draft.userId && (
          <Text className="text-xs text-muted-foreground">
            {typedHolder} was typed earlier. Choose the user to put the asset in their name.
          </Text>
        )}
        {has('department') && (
          <NameField
            label="Department"
            icon={Building}
            placeholder="Choose or type the department"
            names={departmentNames}
            value={draft.department}
            onChange={(department) => change({ department })}
          />
        )}
        {has('branch') && (
          <NameField
            label={kind === 'move' ? 'To branch' : 'Branch (optional)'}
            icon={MapPin}
            placeholder={kind === 'move' ? 'Choose or type the branch' : 'Leave empty to keep the branch'}
            names={branchNames}
            value={draft.branch}
            error={errors.branch}
            onChange={(branch) => change({ branch })}
          />
        )}
        {has('serviceType') && (
          <TextField
            label="Work done"
            placeholder="Service, gas filling, battery, calibration ..."
            maxLength={60}
            autoCapitalize="characters"
            value={draft.serviceType}
            error={errors.serviceType}
            onChangeText={(serviceType) => change({ serviceType })}
          />
        )}
        {has('vendorName') && (
          <TextField
            label={kind === 'repair' ? 'Repair vendor' : 'Vendor (optional)'}
            placeholder="Service centre or shop"
            maxLength={150}
            autoCapitalize="characters"
            value={draft.vendorName}
            error={errors.vendorName}
            onChangeText={(vendorName) => change({ vendorName })}
          />
        )}
        {has('problem') && (
          <TextField
            label="Problem"
            placeholder="What is wrong"
            autoCapitalize="characters"
            value={draft.problem}
            error={errors.problem}
            onChangeText={(problem) => change({ problem })}
          />
        )}
        {has('reason') && (
          <FormField label="Reason" error={errors.reason}>
            <Textarea
              accessibilityLabel="Reason"
              placeholder="Damaged beyond repair, sold ..."
              autoCapitalize="characters"
              value={draft.reason}
              onChangeText={(reason) => change({ reason })}
            />
          </FormField>
        )}
        {has('documentName') && (
          <TextField
            label="Document name (optional)"
            placeholder="RC, insurance policy, warranty card ..."
            autoCapitalize="characters"
            value={draft.documentName}
            onChangeText={(documentName) => change({ documentName })}
          />
        )}
        {has('files') && (
          <FilesField
            label={kind === 'discard' ? 'Photo for the record (optional)' : kind === 'photos' ? 'Photos' : 'File'}
            error={errors.files}
            picker={picker}
            photosOnly={kind === 'photos' || kind === 'discard'}
          />
        )}
        {has('date') && (
          <DateField
            label={action.dateLabel ?? 'Date'}
            value={draft.date}
            onChange={(date) => change({ date })}
            isNeeded
          />
        )}
        {has('expectedDate') && (
          <DateField
            label="Expected back (optional)"
            value={draft.expectedDate}
            onChange={(expectedDate) => change({ expectedDate })}
          />
        )}
        {has('warrantyTill') && (
          <DateField
            label="Warranty till (optional)"
            value={draft.warrantyTill}
            onChange={(warrantyTill) => change({ warrantyTill })}
          />
        )}
        {has('cost') && (
          <TextField
            label="Cost in ₹ (optional)"
            placeholder="0.00"
            keyboardType="decimal-pad"
            value={draft.cost}
            onChangeText={(cost) => change({ cost: amountText(cost) })}
          />
        )}
        {has('reading') && (
          <TextField
            label="Reading (optional)"
            placeholder="Kilometres or hours"
            maxLength={40}
            value={draft.reading}
            onChangeText={(reading) => change({ reading })}
          />
        )}
        {has('nextDueDate') && (
          <DateField
            label="Next due (optional)"
            placeholder="Comes in Renewals"
            value={draft.nextDueDate}
            error={errors.nextDueDate}
            onChange={(nextDueDate) => change({ nextDueDate })}
          />
        )}
        {has('remarks') && (
          <FormField label="Remarks (optional)">
            <Textarea
              accessibilityLabel="Remarks"
              autoCapitalize="characters"
              className="min-h-16"
              value={draft.remarks}
              onChangeText={(remarks) => change({ remarks })}
            />
          </FormField>
        )}
        {poAssets.length > 1 && (
          <SwitchRow
            label={`Put it on all ${poAssets.length} assets of this PO`}
            checked={draft.wholePo}
            onChange={(wholePo) => change({ wholePo })}
          />
        )}
        {oldBills > 0 && (
          <Text className="text-xs text-destructive">
            {oldBills === 1 ? 'A bill is there already' : `${oldBills} of them have a bill already`}; it will be
            replaced.
          </Text>
        )}
      </ScrollView>
      <FormFooter>
        <Button
          icon={action.icon}
          variant={action.isDanger ? 'destructive' : 'default'}
          isLoading={control.isSending}
          onPress={control.send}
        >
          <Text>{action.title}</Text>
        </Button>
      </FormFooter>
    </FormPage>
  );
}
