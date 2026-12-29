import { useEffect, useState } from 'react';
import { Button, Modal, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui';
import axiosInstance from '@/services/axiosInstance';
import { isExchangeNoticeDue, markExchangeNoticeSeen } from '@/utils/exchangeRateNoticeMark';

const dashDay = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('-');
// two decimals, and up to four where the rate has them (a currency quoted per single unit, like the yen)
const rateText = (value) => (Number.isFinite(Number(value)) ? Number(value).toFixed(4).replace(/0{1,2}$/, '') : '');

// Which customs (CBIC) exchange rates are in force and since when, with the rates of the main currencies. It shows
// after every login, and once more by itself when the next rates have come into force (see exchangeRateNoticeMark).
// It only tells - OK closes it. When the rates cannot be read, or there are none yet, nothing is shown: a login must
// never be held up by this.
export default function ExchangeRateNotice() {
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    let isOpen = true;
    axiosInstance.get('/settings/exchange-rates/notice')
      .then((answer) => { if (isOpen && answer.data && isExchangeNoticeDue(answer.data.master)) setNotice(answer.data); })
      .catch(() => {});
    return () => { isOpen = false; };
  }, []);

  if (!notice) return null;
  const close = () => { markExchangeNoticeSeen(notice.master); setNotice(null); };
  return (
    <Modal
      open title="Exchange Rate" width={460} onClose={close}
      description={`Customs exchange rates in force from ${dashDay(notice.master.effective)}`}
      footer={<Button variant="success" autoFocus onClick={close}>OK</Button>}
    >
      <div className="tw:flex tw:flex-col tw:gap-2 tw:text-entry tw:normal-case">
        <div>
          Customs exchange rates are in force from <b>{dashDay(notice.master.effective)}</b> (CBIC notification <b>{notice.master.number}</b>)
          {notice.master.syncedAt ? `, read from ICEGATE on ${dashDay(notice.master.syncedAt)}` : ''}.
        </div>
        {notice.rates.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Currency</TableHead>
                <TableHead className="tw:text-right">Import</TableHead>
                <TableHead className="tw:text-right">Export</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {notice.rates.map((rate) => (
                <TableRow key={rate.code}>
                  <TableCell><b>{rate.code}</b> {rate.name}</TableCell>
                  <TableCell className="tw:text-right">{rateText(rate.importRate)}</TableCell>
                  <TableCell className="tw:text-right">{rateText(rate.exportRate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {notice.next && (
          <div className="tw:text-muted-foreground">Next: CBIC notification {notice.next.number} comes into force on {dashDay(notice.next.effective)}.</div>
        )}
        {notice.tooOld && (
          <div className="tw:rounded tw:border tw:border-[#fdba74] tw:bg-[#fff7ed] tw:px-2 tw:py-1 tw:text-[#9a3412]">
            ICEGATE was not read for two days - a newer notification may be in force. Check Settings &gt; Exchange Rates.
          </div>
        )}
      </div>
    </Modal>
  );
}
