import { useState } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { PickerField } from './PickerField';
import { PickerSheet } from './PickerSheet';

interface SearchPickerFieldProps<Item> {
  label: string;
  error?: string;
  icon: LucideIcon;
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  items: Item[];
  /** the id of the chosen one */
  value: number | null;
  /** what a row says; the search looks in both lines */
  textOf: (item: Item) => { name: string; detail?: string };
  onChange: (item: Item | null) => void;
  /** one that is needed has no cross to take it away */
  isNeeded?: boolean;
}

/** Chooses one of a long list that is on the phone already, with a search in it. */
export function SearchPickerField<Item extends { id: number }>({
  label,
  error,
  icon,
  placeholder,
  searchPlaceholder,
  emptyText,
  items,
  value,
  textOf,
  onChange,
  isNeeded = false,
}: SearchPickerFieldProps<Item>) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const typed = search.trim().toLowerCase();
  const chosen = items.find((item) => item.id === value);

  const open = () => {
    setSearch('');
    setIsOpen(true);
  };
  const choose = (item: Item) => {
    onChange(item);
    setIsOpen(false);
  };

  return (
    <>
      <PickerField
        label={label}
        text={chosen ? textOf(chosen).name : ''}
        placeholder={placeholder}
        error={error}
        onOpen={open}
        onClear={isNeeded ? undefined : () => onChange(null)}
      />
      {isOpen && (
        <PickerSheet
          title={placeholder}
          icon={icon}
          searchPlaceholder={searchPlaceholder}
          search={search}
          onSearch={setSearch}
          items={items.filter((item) => Object.values(textOf(item)).join(' ').toLowerCase().includes(typed))}
          textOf={textOf}
          emptyText={emptyText}
          onChoose={choose}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
}
