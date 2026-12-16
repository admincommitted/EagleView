// Expense List as iCAFFE lays it out: the search strip on top, the voucher's boxes under it.
import { useState } from 'react';
import { useVoucherLink } from './VoucherEntryDesk';
import { useExpenseList } from './ExpenseListParts/hooks/useExpenseList';
import { ExpenseListScreen, ExpenseSearch } from './ExpenseListParts/sections/ExpenseListScreen';

export const EXPENSE_DESK = 'expense';

export default function ExpenseListDesk() {
  const [refreshKey, setRefreshKey] = useState(0);
  const form = useExpenseList({ onChanged: () => setRefreshKey((key) => key + 1) });
  useVoucherLink(form.open);
  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <ExpenseSearch look={form.look} onOpen={form.open} activeId={form.loaded ? form.loaded.id : undefined} refreshKey={refreshKey} />
      <ExpenseListScreen form={form} />
    </div>
  );
}
