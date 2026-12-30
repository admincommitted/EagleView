import type { ReactNode } from 'react';
import { View } from 'react-native';
import { DateField } from './DateField';

/** The filters that are seldom needed, two in a row, below the chips. */
export function FilterPanel({ children }: { children: ReactNode }) {
  return <View className="gap-2 px-3 pb-3">{children}</View>;
}

/** Two fields side by side. */
export function FieldPair({ children }: { children: [ReactNode, ReactNode] }) {
  return (
    <View className="flex-row gap-2">
      {children.map((field, place) => (
        <View key={place} className="flex-1">
          {field}
        </View>
      ))}
    </View>
  );
}

interface PeriodFieldsProps {
  from: string;
  to: string;
  onChange: (changes: { from?: string; to?: string }) => void;
}

export function PeriodFields({ from, to, onChange }: PeriodFieldsProps) {
  return (
    <FieldPair>
      <DateField label="From" placeholder="Any" value={from} onChange={(day) => onChange({ from: day })} />
      <DateField label="To" placeholder="Any" value={to} onChange={(day) => onChange({ to: day })} />
    </FieldPair>
  );
}
