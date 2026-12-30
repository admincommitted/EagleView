import { UserRound } from 'lucide-react-native';
import { SearchPickerField } from '@/components/common/SearchPickerField';
import type { Employee } from '@/types/asset';

interface EmployeeFieldProps {
  userId: number | null;
  employees: Employee[];
  error?: string;
  onChange: (employee: Employee | null) => void;
}

const textOf = (employee: Employee) => ({
  name: employee.name,
  detail: [employee.department, employee.seatNo && `Seat ${employee.seatNo}`].filter(Boolean).join('  |  '),
});

/** Who gets the asset: only a user of EagleView, so that they see it under My Assets. */
export function EmployeeField({ userId, employees, error, onChange }: EmployeeFieldProps) {
  return (
    <SearchPickerField
      label="Employee"
      icon={UserRound}
      placeholder="Choose the employee"
      searchPlaceholder="Name, department or seat"
      emptyText="No such user. Add them in User Management first."
      items={employees}
      value={userId}
      textOf={textOf}
      error={error}
      onChange={onChange}
    />
  );
}
