// Cheque Book Management as iCAFFE lays it out: one page - add the leaves of a cheque book, search them by status,
// cancel or un-cancel the one picked.
import { useChequeBook } from './ChequeBookParts/hooks/useChequeBook';
import { ChequeBookScreen } from './ChequeBookParts/sections/ChequeBookScreen';

export const CHEQUE_BOOK_DESK = 'cheque';

export default function ChequeBookDesk() {
  const form = useChequeBook();
  return <ChequeBookScreen form={form} />;
}
