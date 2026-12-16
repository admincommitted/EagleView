// CSR Posting the way iCAFFE has it: party type, month and fortnight bring the parties (Account Name, CSR, UnPosted);
// a party shows its CSRs - the posted ones by voucher no and the AWBs not posted yet; the AWB details of the one
// picked; the amount lines, each with its account beside it, and Due to Airline worked out from them; Post CSR, Print,
// Clear, Delete CSR.
import { Eye, Printer, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Button, Checkbox, Modal, SelectBox } from '@/components/ui';
import { ActionBar, Badge, Box, Btn, Grid, PostingTable, SuggestBox, fmtDate, inr } from '../../ui';
import { num } from '../../VoucherEntryParts/voucherEntryBoxes';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { AMOUNT_BOXES, CLOSING_BOXES, GST_BOXES, GST_DUE_AGENT_BOXES, PARTY_BOXES, TDS_COMM_BOXES, TDS_CONTRACT_BOXES, TICK_OF, TOP_BOXES } from '../csrPostingBoxes';

const rupees = (value) => (num(value) ? inr(value) : '');
const LINE_BLOCKS = [['Amounts', AMOUNT_BOXES], ['TDS On Comm.', TDS_COMM_BOXES], ['TDS On Contract', TDS_CONTRACT_BOXES], ['GST', GST_BOXES], ['GST On Due Agent', GST_DUE_AGENT_BOXES]];
const DUE_AGENT_GST_KEYS = GST_DUE_AGENT_BOXES.map((box) => box.key);
// the AWB details in the columns of the iCAFFE grid
const AWB_FIGURES = [['Comm. PP', 'commPp'], ['DA PP', 'daPp'], ['DC PP', 'dcPp'], ['Comm. CC', 'commCc'], ['DA CC', 'daCc'], ['DC CC', 'dcCc'], ['Total', 'total']];

export function CsrPostingScreen({ form }) {
  const { top, data, party, header, totals, posting, isPosted, look } = form;
  const shown = {
    partyGstin: header.partyGstin, stateName: header.stateName, stateCode: header.stateCode, totalPrepaid: rupees(totals.totalPrepaid), tdsCommAmount: rupees(totals.tdsComm), tdsContractAmount: rupees(totals.tdsContract),
    dueToAirline: totals.dueToAirline ? inr(totals.dueToAirline) : '',
  };
  // a posted CSR is shown as it was posted; the boxes under a tick open with the tick; with an airline the GST on the
  // due-agent charges stays locked, tick and all
  const locked = (box) => isPosted || (form.isAirline && DUE_AGENT_GST_KEYS.includes(box.key)) || (TICK_OF[box.key] ? !Number(header[TICK_OF[box.key]]) : false);
  const ownBox = (box) => {
    if (box.type === 'address') {
      return <SelectBox id="cs-address" options={form.addresses.map((address) => address.text)} value={header.address || ''} onValueChange={form.pickAddress} placeholder={form.addresses.length ? 'Select' : 'No address in the master'} disabled={isPosted} clearable clearLabel="Select" />;
    }
    if (box.type === 'tdsparty') {
      return <SuggestBox id="cs-tdsParty" text={header.tdsParty || ''} disabled={isPosted} max={box.max} onText={form.setTdsParty} onPick={(entry) => form.setTdsParty(entry.name)} items={form.tdsParties} getKey={(entry) => entry.id} getLabel={(entry) => entry.name || ''} placeholder="Type to search" />;
    }
    return null;
  };
  const grid = (boxes) => <BoxGrid boxes={boxes} idPrefix="cs" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} shownOf={(box) => shown[box.key]} lockedOf={locked} special={ownBox} />;
  const hasCsr = Boolean(form.statusKey);
  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <Box title="CSR Posting" className="tw:bg-card">
        <div className="tw:flex tw:flex-col tw:gap-2.5">
          <BoxGrid boxes={TOP_BOXES} idPrefix="ct" look={look} valueOf={(box) => top[box.key]} onChange={(box, value) => form.setTopBox(box.key, value)} />
          {data && (
            <div id="ct-fortnight-note" className="tw:text-entry tw:text-muted-foreground">
              {data.label}: {fmtDate(data.from)} to {fmtDate(data.to)}. {data.parties.length ? 'Pick a party, then its CSR or its unposted AWBs.' : 'No AWB of this fortnight in the branch of the top bar.'}
              {data.otherCurrency ? ' ' + data.otherCurrency + ' AWB not in rupees left out.' : ''}
            </div>
          )}
          {data && (
            <div className="tw:grid tw:grid-cols-1 tw:gap-2.5 tw:lg:grid-cols-2">
              <Grid title="Parties" maxHeight={200} rows={data.parties} rowKey={(entry) => entry.partyKey} activeKey={form.partyKey || undefined} onRow={form.pickParty} empty="No party for this fortnight"
                cols={[
                  { label: 'Account Name', wrap: true, render: (entry) => <b className="tw:text-head">{entry.partyName}</b> },
                  { label: 'CSR', right: true, render: (entry) => entry.csrCount }, { label: 'UnPosted', right: true, render: (entry) => entry.unpostedCount },
                ]} />
              <Grid title="CSR Status" maxHeight={200} rows={form.statusRows} rowKey={(row) => row.key} activeKey={form.statusKey || undefined} onRow={form.pickStatus} empty="Pick a party - its CSRs come here"
                cols={[
                  { label: 'CSR No./Status', render: (row) => (row.posting ? <b className="tw:text-head">{row.label}</b> : <Badge tone="warn">{row.label}</Badge>) }, { label: 'No of AWB', right: true, render: (row) => row.awbCount },
                  { label: 'Posting Date', render: (row) => (row.posting ? fmtDate(row.posting.postingDate) : '') }, { label: 'Due to Airline', right: true, render: (row) => (row.posting ? inr(row.posting.dueToAirline) : '') },
                ]} />
            </div>
          )}
          {party && hasCsr && (
            <Grid title={'AWB Details - ' + party.partyName} maxHeight={240} rows={form.awbs} rowKey={(awb) => awb.id} empty="No AWB"
              cols={[
                { label: 'Pick', w: 56, render: (awb) => (
                  <Checkbox id={'ca-' + awb.id} aria-label={'Pick ' + awb.awbNumber} disabled={isPosted} checked={isPosted || Boolean(form.ticked[awb.id])} onCheckedChange={(checked) => form.tick(awb.id, checked === true)} />
                ) },
                { label: 'AWB No.', render: (awb) => <b>{awb.awbNumber}</b> }, { label: 'AWB Dt.', render: (awb) => fmtDate(awb.date) }, { label: 'Dstn.', render: (awb) => awb.destination }, { label: 'Ch.Wt.', right: true, render: (awb) => awb.chargeableWeight },
                ...AWB_FIGURES.map(([label, key]) => ({ label, right: true, render: (awb) => rupees(awb[key]) })),
              ]} />
          )}
        </div>
      </Box>

      {party && hasCsr && (
        <Box title={'CSR of ' + party.partyName} className="tw:bg-card">
          <div className="tw:flex tw:flex-col tw:gap-2.5">
            {grid(PARTY_BOXES)}
            {LINE_BLOCKS.map(([title, boxes]) => <Box key={title} title={title} className="tw:bg-card" pad={8}>{grid(boxes)}</Box>)}
            {grid(CLOSING_BOXES)}
            {isPosted && (
              <div className="tw:text-[10.5px] tw:text-muted-foreground">
                Posted - voucher {posting.voucherNumber}{posting.voucherStatus ? ' (' + posting.voucherStatus + ')' : ''} | Entered {posting.enteredBy ? 'by ' + posting.enteredBy + ' ' : ''}on {fmtDate(posting.createdAt)}. To change it, Delete CSR and post it again.
              </div>
            )}
          </div>
        </Box>
      )}

      <ActionBar note={form.message}>
        <Btn kind="save" onClick={form.post} disabled={!hasCsr || isPosted || form.isBusy}><Save /> Post CSR</Btn>
        <Btn onClick={form.print}><Printer /> Print</Btn>
        <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
        <Btn kind="danger" onClick={form.removeCsr} disabled={!isPosted}><Trash2 /> Delete CSR</Btn>
        <Btn onClick={form.showPreview} disabled={!hasCsr || isPosted}><Eye /> Preview Voucher</Btn>
      </ActionBar>

      {form.preview && (
        <Modal open onClose={() => form.setPreview(null)} width={760} title="Preview Voucher" footer={<Button onClick={() => form.setPreview(null)}>Close</Button>}>
          <PostingTable title="What Post CSR will post" lines={form.preview.lines} />
        </Modal>
      )}
    </div>
  );
}
