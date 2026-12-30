import { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { ChoiceField } from '@/components/common/ChoiceField';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FieldPair } from '@/components/common/FilterPanel';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SelectField } from '@/components/common/SelectField';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { TitledCard } from '@/components/common/TitledCard';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { CATEGORY_GROUPS, TRACK_BY_OPTIONS } from '@/constants/assets';
import { useAssetCategoryForm } from '@/hooks/useAssetCategoryForm';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { AssetCategory } from '@/types/asset';
import { CategoryFieldEditor } from './CategoryFieldEditor';

const GROUP_OPTIONS = CATEGORY_GROUPS.map((group) => ({ value: group, label: group }));

/** A kind of asset: its code, and the boxes that only this kind has. */
export function AssetCategoryForm({ category }: { category?: AssetCategory }) {
  const rights = useHelpdeskStore((state) => state.purchase.assets);
  const control = useAssetCategoryForm(category);
  const { draft, change, fields, errors, busyWith } = control;
  const [isAsking, setIsAsking] = useState(false);
  const maySave = category ? rights.edit : rights.add;

  const confirmRemoval = async () => {
    await control.remove();
    setIsAsking(false);
  };

  return (
    <FormPage>
      <ScreenHeader
        title={category ? 'Edit Asset Category' : 'New Asset Category'}
        showBack
        right={
          category &&
          rights.remove && <HeaderButton icon={Trash2} label="Delete category" onPress={() => setIsAsking(true)} />
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <TextField
          label="Name"
          placeholder="CCTV Camera"
          value={draft.name}
          error={errors.name}
          onChangeText={(name) => change({ name })}
        />
        <FieldPair>
          <TextField
            label="Code"
            placeholder="CCTV"
            autoCapitalize="characters"
            value={draft.code}
            error={errors.code}
            onChangeText={control.changeCode}
          />
          <SelectField
            label="Group"
            placeholder="Choose the group"
            options={GROUP_OPTIONS}
            value={draft.groupName}
            onChange={(groupName) => change({ groupName })}
          />
        </FieldPair>
        <ChoiceField
          label="Kept as"
          options={TRACK_BY_OPTIONS}
          value={draft.trackBy}
          onChange={(trackBy) => change({ trackBy })}
        />
        <SwitchRow
          label="Active"
          hint="Can be chosen on a new asset"
          checked={draft.isActive}
          onChange={(isActive) => change({ isActive })}
        />
        <TitledCard title={`Boxes of this category (${fields.length})`}>
          <Text className="text-xs text-muted-foreground">
            Brand, model, serial no., branch, value and warranty are on every asset. Add only what is special to this
            kind.
          </Text>
          {fields.map((field, index) => (
            <CategoryFieldEditor
              key={field.rowId}
              field={field}
              isFirst={index === 0}
              isLast={index === fields.length - 1}
              control={control}
            />
          ))}
          <Button icon={Plus} variant="secondary" size="sm" onPress={control.addField}>
            <Text>Add box</Text>
          </Button>
        </TitledCard>
      </ScrollView>
      {maySave && (
        <FormFooter error={errors.name ?? errors.code ?? Object.values(errors.boxes).find(Boolean)}>
          <Button icon={Save} isLoading={busyWith === 'save'} disabled={busyWith !== null} onPress={control.save}>
            <Text>Save</Text>
          </Button>
        </FormFooter>
      )}
      {category && (
        <ConfirmDialog
          isOpen={isAsking}
          title={`Delete ${category.name}?`}
          text="This works only while no asset uses it. Otherwise switch Active off."
          confirmLabel="Delete"
          confirmIcon={Trash2}
          isBusy={busyWith === 'remove'}
          onConfirm={confirmRemoval}
          onCancel={() => setIsAsking(false)}
        />
      )}
    </FormPage>
  );
}
