// CSR Posting as iCAFFE lays it out: one page - the fortnight's parties and AWBs on top, the CSR of the party under them.
import { useCsrPosting } from './CsrPostingParts/hooks/useCsrPosting';
import { CsrPostingScreen } from './CsrPostingParts/sections/CsrPostingScreen';

export const CSR_POSTING_DESK = 'csr';

export default function CsrPostingDesk() {
  const form = useCsrPosting();
  return <CsrPostingScreen form={form} />;
}
