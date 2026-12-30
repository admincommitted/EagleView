import { useState } from 'react';
import { RefreshCw, Save, Trash2 } from 'lucide-react-native';
import { FlatList, View } from 'react-native';
import { CheckRow } from '@/components/common/CheckRow';
import { ChoiceField } from '@/components/common/ChoiceField';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FormField } from '@/components/common/FormField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { ListSkeleton } from '@/components/common/ListSkeleton';
import { Notice } from '@/components/common/Notice';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { CATEGORY_TYPES } from '@/constants/categories';
import { useCategoryForm } from '@/hooks/useCategoryForm';
import type { Category } from '@/types/helpdesk';

const NAME_MAX = 80;

export function CategoryForm({ category }: { category?: Category }) {
  const form = useCategoryForm(category);
  const { draft, users } = form;
  const [search, setSearch] = useState('');
  const [isAsking, setIsAsking] = useState(false);

  // those already on the category come first; the order stays still while ticking
  const [firstIds] = useState(draft.resolverIds);
  const typed = search.trim().toLowerCase();
  const people = (users ?? [])
    .filter((user) => `${user.name} ${user.department}`.toLowerCase().includes(typed))
    .sort((one, other) => Number(firstIds.includes(other.id)) - Number(firstIds.includes(one.id)));
  const chosenCount = (users ?? []).filter((user) => draft.resolverIds.includes(user.id)).length;

  const confirmRemoval = async () => {
    await form.remove();
    // closed after a failure too: the message shows on the page, behind the dialog
    setIsAsking(false);
  };

  return (
    <FormPage>
      <ScreenHeader
        title={category ? 'Edit Category' : 'New Category'}
        showBack
        right={category && <HeaderButton icon={Trash2} label="Remove category" onPress={() => setIsAsking(true)} />}
      />
      <FlatList
        data={people}
        keyExtractor={(user) => String(user.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <CheckRow
            name={item.name}
            detail={item.department}
            leading={<UserAvatar name={item.name} />}
            isChosen={draft.resolverIds.includes(item.id)}
            onPress={() => form.toggleResolver(item.id)}
          />
        )}
        ListHeaderComponent={
          <View className="gap-3 p-3">
            <ChoiceField
              label="For"
              options={CATEGORY_TYPES}
              value={draft.type}
              onChange={(type) => form.change({ type })}
            />
            <TextField
              label="Category"
              placeholder="Printer / Scanner, AC / Electrical ..."
              maxLength={NAME_MAX}
              value={draft.name}
              error={form.nameError}
              onChangeText={(name) => form.change({ name })}
            />
            <SwitchRow
              label="Active"
              hint="Can be chosen on a new ticket"
              checked={draft.isActive}
              onChange={(isActive) => form.change({ isActive })}
            />
            <FormField label={`Who resolves these tickets${chosenCount ? ` (${chosenCount})` : ''}`}>
              <Text className="text-xs text-muted-foreground">
                They are told of every new ticket of this category and can work on it
              </Text>
              <SearchInput value={search} onChangeText={setSearch} placeholder="Search a person" />
            </FormField>
            {form.usersError !== '' && (
              <View className="gap-2">
                <Notice tone="error">{form.usersError}</Notice>
                <Button icon={RefreshCw} variant="outline" size="sm" onPress={form.loadUsers}>
                  <Text>Try again</Text>
                </Button>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          <>
            {users && <Text className="p-4 text-center text-[13px] text-muted-foreground">Nobody matches</Text>}
            {!users && !form.usersError && <ListSkeleton label="Loading the people" />}
          </>
        }
      />
      <FormFooter>
        <Button icon={Save} isLoading={form.busyWith === 'save'} disabled={form.busyWith !== null} onPress={form.save}>
          <Text>Save</Text>
        </Button>
      </FormFooter>
      {category && (
        <ConfirmDialog
          isOpen={isAsking}
          title={`Remove ${category.name}?`}
          text="If it has tickets it is only switched off."
          confirmLabel="Remove"
          confirmIcon={Trash2}
          isBusy={form.busyWith === 'remove'}
          onConfirm={confirmRemoval}
          onCancel={() => setIsAsking(false)}
        />
      )}
    </FormPage>
  );
}
