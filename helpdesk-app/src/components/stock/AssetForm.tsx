import { MapPin, Save, Tags } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { ChoiceField } from '@/components/common/ChoiceField';
import { DateField } from '@/components/common/DateField';
import { FieldPair } from '@/components/common/FilterPanel';
import { FormField } from '@/components/common/FormField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { NameField } from '@/components/common/NameField';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchPickerField } from '@/components/common/SearchPickerField';
import { TextField } from '@/components/common/TextField';
import { TitledCard } from '@/components/common/TitledCard';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { OWNERSHIP_OPTIONS } from '@/constants/assets';
import { useAssetForm } from '@/hooks/useAssetForm';
import { useBranchNames } from '@/hooks/useBranchNames';
import { tagOf } from '@/lib/assetText';
import type { Asset, AssetCategory, AssetDraft } from '@/types/asset';
import { CategoryBox } from './CategoryBox';

interface AssetFormProps {
  categories: AssetCategory[];
  asset?: Asset;
}

/** An asset of the register: what it is, the boxes of its category, and how it was bought or rented. */
export function AssetForm({ categories, asset }: AssetFormProps) {
  const { draft, change, changeDetail, errors, category, offered, isSaving, save } = useAssetForm(categories, asset);
  const branchNames = useBranchNames();
  const isRented = draft.ownership !== 'OWN';
  const boxes = category?.fields ?? [];

  const text = (field: keyof AssetDraft & string, label: string) => (
    <TextField
      label={label}
      autoCapitalize="characters"
      value={String(draft[field])}
      onChangeText={(value) => change(field, value)}
    />
  );
  const amount = (field: 'purchaseValue' | 'rentAmount', label: string) => (
    <TextField
      label={label}
      keyboardType="decimal-pad"
      placeholder="0.00"
      value={draft[field]}
      onChangeText={(value) => change(field, value)}
    />
  );
  const day = (field: 'inwardDate' | 'warrantyExpiryDate' | 'rentTill', label: string) => (
    <DateField label={label} placeholder="Choose" value={draft[field]} onChange={(value) => change(field, value)} />
  );

  return (
    <FormPage>
      <ScreenHeader title={asset ? `Edit ${tagOf(asset)}` : 'New Asset'} showBack />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <SearchPickerField
          label="Category"
          icon={Tags}
          placeholder="Choose the category"
          searchPlaceholder="Laptop, vehicle, chair ..."
          emptyText="No such category"
          items={offered}
          value={Number(draft.categoryId) || null}
          textOf={(one) => ({ name: `${one.name} (${one.code})`, detail: one.groupName ?? '' })}
          error={errors.categoryId}
          onChange={(chosen) => change('categoryId', chosen ? String(chosen.id) : '')}
          isNeeded
        />
        <TextField
          label="Asset name"
          placeholder="DELL LATITUDE 3420, SWIFT DZIRE ..."
          autoCapitalize="characters"
          value={draft.assetName}
          error={errors.assetName}
          onChangeText={(assetName) => change('assetName', assetName)}
        />
        {!asset && (
          <TextField
            label="Asset code (optional)"
            placeholder={category ? `Next free ${category.code} number` : 'Given by itself'}
            autoCapitalize="characters"
            value={draft.assetTag}
            onChangeText={(assetTag) => change('assetTag', assetTag)}
          />
        )}
        <FieldPair>
          {text('brand', 'Brand')}
          {text('model', 'Model')}
        </FieldPair>
        {text('serialNo', 'Serial no.')}
        <FieldPair>
          <NameField
            label="Branch"
            icon={MapPin}
            placeholder={asset ? 'Choose' : 'Head Office'}
            names={branchNames}
            value={draft.branch}
            onChange={(branch) => change('branch', branch)}
          />
          {text('location', 'Floor / room')}
        </FieldPair>
        {category?.trackBy === 'COUNT' && (
          <TextField
            label="Quantity"
            keyboardType="number-pad"
            value={draft.quantity}
            onChangeText={(quantity) => change('quantity', quantity.replace(/\D/g, ''))}
          />
        )}
        {category && boxes.length > 0 && (
          <TitledCard title={`${category.name} details`}>
            {boxes.map(
              (field) =>
                field.key && (
                  <CategoryBox
                    key={field.key}
                    field={field}
                    value={draft.details[field.key] ?? ''}
                    error={errors.details[field.key]}
                    onChange={(value) => changeDetail(field.key ?? '', value)}
                  />
                ),
            )}
          </TitledCard>
        )}
        <FieldPair>
          {amount('purchaseValue', 'Value in ₹')}
          {day('inwardDate', 'Inward date')}
        </FieldPair>
        <FieldPair>
          {text('billNo', 'Bill no.')}
          {day('warrantyExpiryDate', 'Warranty till')}
        </FieldPair>
        {text('vendorName', 'Vendor')}
        <ChoiceField
          label="Own or rented"
          options={OWNERSHIP_OPTIONS}
          value={draft.ownership}
          onChange={(ownership) => change('ownership', ownership)}
        />
        {isRented && (
          <>
            {text('rentVendor', draft.ownership === 'LEASE' ? 'Lease from' : 'Rented from')}
            <FieldPair>
              {amount('rentAmount', 'Rent a month in ₹')}
              {day('rentTill', 'Agreement till')}
            </FieldPair>
          </>
        )}
        <FormField label="Remarks">
          <Textarea
            accessibilityLabel="Remarks"
            autoCapitalize="characters"
            className="min-h-16"
            value={draft.description}
            onChangeText={(description) => change('description', description)}
          />
        </FormField>
      </ScrollView>
      <FormFooter error={errors.categoryId ?? errors.assetName ?? Object.values(errors.details).find(Boolean)}>
        <Button icon={Save} isLoading={isSaving} onPress={save}>
          <Text>Save</Text>
        </Button>
      </FormFooter>
    </FormPage>
  );
}
