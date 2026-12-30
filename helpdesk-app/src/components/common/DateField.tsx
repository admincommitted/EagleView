import { useState } from 'react';
import { CalendarDays } from 'lucide-react-native';
import { dayOf } from '@/lib/ticketText';
import { CalendarSheet } from './CalendarSheet';
import { PickerField } from './PickerField';

interface DateFieldProps {
  label: string;
  error?: string;
  placeholder?: string;
  /** 2026-12-28, or empty */
  value: string;
  onChange: (day: string) => void;
  /** a date that is needed has no cross to take it away */
  isNeeded?: boolean;
}

/** A day chosen on a calendar. */
export function DateField({
  label,
  error,
  placeholder = 'Choose the date',
  value,
  onChange,
  isNeeded = false,
}: DateFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const choose = (day: string) => {
    onChange(day);
    setIsOpen(false);
  };

  return (
    <>
      <PickerField
        label={label}
        error={error}
        icon={CalendarDays}
        text={value && dayOf(value)}
        placeholder={placeholder}
        onOpen={() => setIsOpen(true)}
        onClear={isNeeded ? undefined : () => onChange('')}
      />
      {isOpen && <CalendarSheet title={label} value={value} onChoose={choose} onClose={() => setIsOpen(false)} />}
    </>
  );
}
