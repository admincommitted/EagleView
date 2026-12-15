// Inter Branch Transfer as iCAFFE lays it out: Raise - Bank, Raise - Cash, Accept - Bank and Accept - Cash are four
// menu entries on two pages. The menu item says which page (`desk`) and which kind of money (`kind`).
import { useBranchRaise } from './BranchTransferParts/hooks/useBranchRaise';
import { useBranchAccept } from './BranchTransferParts/hooks/useBranchAccept';
import { BranchRaiseScreen } from './BranchTransferParts/sections/BranchRaiseScreen';
import { BranchAcceptScreen } from './BranchTransferParts/sections/BranchAcceptScreen';

export const BRANCH_RAISE_DESK = 'ibraise';
export const BRANCH_ACCEPT_DESK = 'ibaccept';

export function BranchRaiseDesk({ kind }) {
  const form = useBranchRaise(kind);
  return <BranchRaiseScreen form={form} />;
}

export function BranchAcceptDesk({ kind }) {
  const form = useBranchAccept(kind);
  return <BranchAcceptScreen form={form} />;
}
