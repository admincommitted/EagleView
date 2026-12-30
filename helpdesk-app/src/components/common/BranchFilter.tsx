import { useBranchNames } from '@/hooks/useBranchNames';
import { SelectField } from './SelectField';

interface BranchFilterProps {
  /** what the server calls every branch */
  anyValue: string;
  value: string;
  onChange: (branch: string) => void;
}

export function BranchFilter({ anyValue, value, onChange }: BranchFilterProps) {
  const branchNames = useBranchNames();
  const options = [
    { value: anyValue, label: 'All branches' },
    ...branchNames.map((name) => ({ value: name, label: name })),
  ];
  return <SelectField label="Branch" placeholder="All branches" options={options} value={value} onChange={onChange} />;
}
