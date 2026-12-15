// Trade Invoice, Non Trade Invoice and their Reverse Charges versions as iCAFFE lays them out: three tabs - the
// invoice, its Credit Note and Search. A bill clicked in Search opens in its own tab for Modify / Delete / Print.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { askConfirm } from '@/components/common/askConfirm';
import { Tabs } from './ui';
import { useVoucherLink } from './VoucherEntryDesk';
import { BILL, CREDIT_NOTE, PURCHASE_SCREENS } from './PurchaseEntryParts/purchaseEntryBoxes';
import { usePurchaseEntry } from './PurchaseEntryParts/hooks/usePurchaseEntry';
import { PurchaseEntryScreen } from './PurchaseEntryParts/sections/PurchaseEntryScreen';
import { PurchaseSearch } from './PurchaseEntryParts/sections/PurchaseSearch';

export const PURCHASE_ENTRY_SCREENS = Object.keys(PURCHASE_SCREENS);
const SEARCH = 'search';

export default function PurchaseEntryDesk({ screen }) {
  const [, setParams] = useSearchParams();
  const [isSearching, setIsSearching] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  // a bill of another purchase screen (a link from a report or an approval) is opened on its own screen
  const openOnScreen = (otherScreen, voucherId) => setParams((old) => {
    const next = new URLSearchParams(old);
    next.set('item', otherScreen);
    next.set('voucher', String(voucherId));
    return next;
  }, { replace: true });
  const form = usePurchaseEntry({ screen, onChanged: () => setRefreshKey((key) => key + 1), onOtherScreen: openOnScreen });
  const openBill = async (id) => { await form.open(id); setIsSearching(false); };
  useVoucherLink(openBill);

  const pickTab = async (tab) => {
    if (tab === SEARCH) { setIsSearching(true); return; }
    // the other kind starts on a blank form: lines typed for a bill are not carried into a credit note
    if (tab !== form.kind) {
      const hasTyped = !form.loaded && form.lines.length > 0;
      if (hasTyped && !(await askConfirm({ title: 'Leave this bill', message: 'The lines typed here are not saved. Leave them?', okLabel: 'Leave', tone: 'danger' }))) return;
      form.startNew(tab);
    }
    setIsSearching(false);
  };

  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <Tabs value={isSearching ? SEARCH : form.kind} onChange={pickTab}
        tabs={[{ id: BILL, label: PURCHASE_SCREENS[screen].title }, { id: CREDIT_NOTE, label: 'Credit Note' }, { id: SEARCH, label: 'Search' }]} />
      <div className={isSearching ? '' : 'tw:hidden'}>
        <PurchaseSearch screen={screen} look={form.look} onOpen={openBill} activeId={form.loaded ? form.loaded.id : undefined} refreshKey={refreshKey} />
      </div>
      {!isSearching && <PurchaseEntryScreen form={form} />}
    </div>
  );
}
