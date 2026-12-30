import { useState } from 'react';
import { Save, Trash2 } from 'lucide-react-native';
import { FlatList, View } from 'react-native';
import { CheckRow } from '@/components/common/CheckRow';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DateField } from '@/components/common/DateField';
import { FilesField } from '@/components/common/FilesField';
import { FieldPair } from '@/components/common/FilterPanel';
import { FormField } from '@/components/common/FormField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { SelectField } from '@/components/common/SelectField';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { CONTRACT_TYPES, type ContractType } from '@/constants/assets';
import { useContractForm } from '@/hooks/useContractForm';
import { assetMatches, isInUse, tagOf } from '@/lib/assetText';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { Asset, ContractFields, ContractLine } from '@/types/asset';

interface ContractFormProps {
  assets: Asset[];
  contract?: ContractLine;
}

/** An AMC, insurance or other contract, and the assets it covers. */
export function ContractForm({ assets, contract }: ContractFormProps) {
  const rights = useHelpdeskStore((state) => state.purchase.assets);
  const form = useContractForm(contract);
  const { draft, change, assetIds, errors } = form;
  const [search, setSearch] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const maySave = contract ? rights.edit : rights.add;

  // those covered already come first; the order stays still while ticking
  const [firstIds] = useState(assetIds);
  const typed = search.trim().toLowerCase();
  const shown = assets
    .filter((asset) => (isInUse(asset) || firstIds.includes(asset.id)) && assetMatches(asset, typed))
    .sort((one, other) => Number(firstIds.includes(other.id)) - Number(firstIds.includes(one.id)));

  const text = (field: keyof ContractFields, label: string, keyboardType: 'default' | 'phone-pad' = 'default') => (
    <TextField
      label={label}
      keyboardType={keyboardType}
      autoCapitalize="characters"
      value={draft[field]}
      onChangeText={(value) => change(field, value)}
    />
  );

  const confirmRemoval = async () => {
    await form.remove();
    setIsAsking(false);
  };

  return (
    <FormPage>
      <ScreenHeader
        title={contract ? 'Edit Contract' : 'New Contract'}
        showBack
        right={
          contract &&
          rights.remove && <HeaderButton icon={Trash2} label="Delete contract" onPress={() => setIsAsking(true)} />
        }
      />
      <FlatList
        data={shown}
        keyExtractor={(asset) => String(asset.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <CheckRow
            name={`${tagOf(item)}  ${item.assetName}`}
            detail={[item.category, item.branch].filter(Boolean).join('  |  ')}
            isChosen={assetIds.includes(item.id)}
            onPress={() => form.toggleAsset(item.id)}
          />
        )}
        ListHeaderComponent={
          <View className="gap-3 p-3">
            <FieldPair>
              <SelectField
                label="Type"
                placeholder="Choose the type"
                options={CONTRACT_TYPES}
                value={draft.contractType}
                onChange={(type) => change('contractType', type as ContractType)}
              />
              {text('contractNo', 'Contract / policy no.')}
            </FieldPair>
            {text('vendorName', 'Vendor / company')}
            <FieldPair>
              <DateField
                label="Start date"
                placeholder="Choose"
                value={draft.startDate}
                onChange={(day) => change('startDate', day)}
              />
              <DateField
                label="End date"
                placeholder="Choose"
                value={draft.endDate}
                error={errors.endDate}
                onChange={(day) => change('endDate', day)}
                isNeeded
              />
            </FieldPair>
            <FieldPair>
              <TextField
                label="Amount in ₹"
                placeholder="0.00"
                keyboardType="decimal-pad"
                value={draft.amount}
                onChangeText={form.changeAmount}
              />
              <TextField
                label="Visits a year"
                keyboardType="number-pad"
                value={draft.visitsPerYear}
                onChangeText={(visits) => change('visitsPerYear', visits.replace(/\D/g, ''))}
              />
            </FieldPair>
            <FieldPair>
              {text('contactName', 'Contact person')}
              {text('contactPhone', 'Contact phone', 'phone-pad')}
            </FieldPair>
            {text('remarks', 'Remarks')}
            <FilesField
              label={contract?.documentUrl ? 'New document (replaces the old one)' : 'Document (optional)'}
              picker={form.picker}
            />
            {contract && (
              <SwitchRow
                label="Active"
                hint="Switch it off once it is renewed or stopped"
                checked={form.isActive}
                onChange={form.setIsActive}
              />
            )}
            <FormField label={`Assets it covers (${assetIds.length})`} error={errors.assetIds}>
              <SearchInput value={search} onChangeText={setSearch} placeholder="Code, name, category" />
            </FormField>
          </View>
        }
        ListEmptyComponent={
          <Text className="p-4 text-center text-[13px] text-muted-foreground">
            {assets.length > 0 ? 'No asset matches' : 'No asset yet'}
          </Text>
        }
      />
      {maySave && (
        <FormFooter error={errors.endDate ?? errors.assetIds}>
          <Button
            icon={Save}
            isLoading={form.busyWith === 'save'}
            disabled={form.busyWith !== null}
            onPress={form.save}
          >
            <Text>Save</Text>
          </Button>
        </FormFooter>
      )}
      <ConfirmDialog
        isOpen={isAsking}
        title="Delete this contract?"
        text="It is taken off all its assets and can not be brought back. If it only ended, switch Active off instead."
        confirmLabel="Delete"
        confirmIcon={Trash2}
        isBusy={form.busyWith === 'remove'}
        onConfirm={confirmRemoval}
        onCancel={() => setIsAsking(false)}
      />
    </FormPage>
  );
}
