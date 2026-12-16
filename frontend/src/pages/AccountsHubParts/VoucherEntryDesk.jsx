// Receipt, Payment and Journal Voucher as iCAFFE lays them out: the search of the vouchers on top, the entry boxes
// under it. A voucher clicked in the search opens in the boxes for Modify / Delete / Print.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CASH_SCREENS, JOURNAL_SCREEN } from './VoucherEntryParts/voucherEntryBoxes';
import { useCashEntry } from './VoucherEntryParts/hooks/useCashEntry';
import { useJournalEntry } from './VoucherEntryParts/hooks/useJournalEntry';
import { CashEntryScreen } from './VoucherEntryParts/sections/CashEntryScreen';
import { JournalEntryScreen } from './VoucherEntryParts/sections/JournalEntryScreen';
import { EntrySearch } from './VoucherEntryParts/sections/EntryParts';

export const ENTRY_SCREENS = ['receipt', 'payment', 'journal'];

// ?voucher=<id> in the address (a link from a report, the accounts search or an approval) opens that voucher once
export function useVoucherLink(open) {
  const [params, setParams] = useSearchParams();
  const voucherId = params.get('voucher');
  useEffect(() => {
    if (!voucherId) return;
    open(voucherId);
    const next = new URLSearchParams(params);
    next.delete('voucher');
    setParams(next, { replace: true });
  }, [voucherId]); // eslint-disable-line react-hooks/exhaustive-deps
}

function CashDesk({ screen }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const form = useCashEntry({ screen, onChanged: () => setRefreshKey((key) => key + 1) });
  const config = CASH_SCREENS[screen];
  useVoucherLink(form.open);
  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <EntrySearch screen={screen} title={config.title} boxes={config.search} look={form.look} onOpen={form.open} activeId={form.loaded ? form.loaded.id : undefined} refreshKey={refreshKey} hasCheque />
      <CashEntryScreen form={form} />
    </div>
  );
}

function JournalDesk() {
  const [refreshKey, setRefreshKey] = useState(0);
  const form = useJournalEntry({ onChanged: () => setRefreshKey((key) => key + 1) });
  useVoucherLink(form.open);
  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <EntrySearch screen="journal" title={JOURNAL_SCREEN.title} boxes={JOURNAL_SCREEN.search} look={form.look} onOpen={form.open} activeId={form.loaded ? form.loaded.id : undefined} refreshKey={refreshKey} findLabel="Query" />
      <JournalEntryScreen form={form} />
    </div>
  );
}

export default function VoucherEntryDesk({ screen }) {
  return screen === 'journal' ? <JournalDesk /> : <CashDesk key={screen} screen={screen} />;
}
