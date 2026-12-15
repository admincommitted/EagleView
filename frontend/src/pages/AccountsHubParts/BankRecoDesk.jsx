// Bank Reconciliation as iCAFFE lays it out: one page - search the cheques of a bank, type or upload their Clear
// Dates, Update, and print the reconciliation statement.
import { useBankReco } from './BankRecoParts/hooks/useBankReco';
import { BankRecoScreen } from './BankRecoParts/sections/BankRecoScreen';

export const BANK_RECO_DESK = 'brs';

export default function BankRecoDesk() {
  const form = useBankReco();
  return <BankRecoScreen key={form.clearCount} form={form} />;
}
