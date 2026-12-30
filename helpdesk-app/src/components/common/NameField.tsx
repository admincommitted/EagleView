import { useState } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { PickerField } from './PickerField';
import { PickerSheet } from './PickerSheet';

interface NameFieldProps {
  label: string;
  error?: string;
  icon: LucideIcon;
  placeholder: string;
  /** the names offered */
  names: string[];
  value: string;
  onChange: (name: string) => void;
}

interface NameRow {
  id: number;
  name: string;
  detail?: string;
}

/** A name chosen from a list, or typed when it is not there. */
export function NameField({ label, error, icon, placeholder, names, value, onChange }: NameFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');

  const typed = search.trim();
  const found: NameRow[] = names
    .map((name, id) => ({ id, name }))
    .filter(({ name }) => name.toLowerCase().includes(typed.toLowerCase()));
  const isListed = names.some((name) => name.toLowerCase() === typed.toLowerCase());
  const rows = typed && !isListed ? [...found, { id: -1, name: typed, detail: 'Use what is typed' }] : found;

  const open = () => {
    setSearch('');
    setIsOpen(true);
  };
  const choose = ({ name }: NameRow) => {
    onChange(name);
    setIsOpen(false);
  };

  return (
    <>
      <PickerField
        label={label}
        error={error}
        text={value}
        placeholder={placeholder}
        onOpen={open}
        onClear={() => onChange('')}
      />
      {isOpen && (
        <PickerSheet
          title={label}
          icon={icon}
          searchPlaceholder="Search, or type a name"
          search={search}
          onSearch={setSearch}
          items={rows}
          textOf={(row) => row}
          emptyText="Type the name above"
          onChoose={choose}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
}
