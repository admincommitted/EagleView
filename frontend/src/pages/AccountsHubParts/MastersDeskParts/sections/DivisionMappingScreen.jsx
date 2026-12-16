// Division Mapping the way iCAFFE has it: every branch with its four divisions in a list; tick the ones to map, pick
// the account and (if wanted) an e-mail id, and Modify writes them on every ticked line.
import { useEffect, useState } from 'react';
import { Pencil, RotateCcw } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Input } from '@/components/ui';
import { ActionBar, Box, Btn, Field, Grid, LedgerPicker, fmtDate, lookup } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { tickColumn } from '../../OtherDeskParts/sections/tickColumn';

const MAX_EMAIL_LENGTH = 50;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const keyOf = (row) => row.branchCode + '|' + row.division;

export function DivisionMappingScreen() {
  const [rows, setRows] = useState([]);
  const [ledgers, setLedgers] = useState([]);
  const [ledgerId, setLedgerId] = useState('');
  const [email, setEmail] = useState('');
  const [picked, setPicked] = useState({});
  const [message, setMessage] = useState('');

  const load = async () => {
    try { setRows(await accountsApi.hubDivisionMapping()); } catch (error) { setMessage('Not loaded: ' + errorMessage(error)); }
  };
  useEffect(() => {
    const start = async () => { setLedgers(await lookup('ledgers')); load(); };
    start();
  }, []);

  const ticked = rows.filter((row) => picked[keyOf(row)]);
  const clear = () => { setLedgerId(''); setEmail(''); setPicked({}); setMessage(''); };
  // ticking a mapped line with the boxes still empty shows what it is mapped to, ready to be changed
  const tick = (row) => {
    const turningOn = !picked[keyOf(row)];
    setPicked((current) => ({ ...current, [keyOf(row)]: turningOn ? 1 : 0 }));
    if (turningOn && !ledgerId && row.ledgerId) { setLedgerId(row.ledgerId); setEmail(row.email || ''); }
  };
  const problemOf = () => {
    if (!ledgerId) return 'Enter Account Name';
    if (email.trim() && !EMAIL.test(email.trim())) return 'Email ID is not valid';
    if (!ticked.length) return 'Select at least one Branch / Division';
    return '';
  };
  const modify = async () => {
    const problem = problemOf();
    setMessage(problem);
    if (problem) return;
    try {
      await accountsApi.hubSaveDivisionMapping({ ledgerId, email: email.trim(), rows: ticked.map((row) => ({ branchCode: row.branchCode, division: row.division })) });
      setLedgerId(''); setEmail(''); setPicked({});
      setMessage('Updated - Account Mapped Successfully');
      load();
    } catch (error) {
      setMessage('Not saved: ' + errorMessage(error));
    }
  };

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2.5">
      <Box title="Division Mapping" className="tw:bg-card">
        <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-3 tw:sm:grid-cols-2 tw:lg:grid-cols-4">
          <Field label="Account Name" required span={2}>
            <LedgerPicker id="dm-account" list={ledgers} value={ledgerId} onChange={(id) => setLedgerId(id || '')} placeholder="Type to search" />
          </Field>
          <Field label="Email ID" span={2}>
            <Input id="dm-email" data-allow-text="" maxLength={MAX_EMAIL_LENGTH} value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
        </div>
      </Box>
      <ActionBar note={message}>
        <Btn kind="save" onClick={modify}><Pencil /> Modify</Btn>
        <Btn kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>
      </ActionBar>
      <Grid
        title={'Branch / Division (' + rows.length + ')'} maxHeight="calc(100vh - 330px)" minHeight={120}
        rows={rows} rowKey={keyOf} onRow={tick} empty="No branches yet"
        cols={[
          tickColumn({ rows, picked, setPicked, keyOf }),
          { label: 'Branch Name', render: (row) => row.branchName },
          { label: 'Division Name', render: (row) => row.divisionName },
          { label: 'Account Name', render: (row) => row.accountName },
          { label: 'Email', render: (row) => row.email },
          { label: 'Modify By', render: (row) => row.modifiedBy },
          { label: 'Modify Date', render: (row) => (row.updatedAt ? fmtDate(row.updatedAt) : '') },
        ]}
      />
    </div>
  );
}
