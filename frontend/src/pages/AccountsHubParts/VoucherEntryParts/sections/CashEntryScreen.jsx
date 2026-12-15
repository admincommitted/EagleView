// Receipt Voucher and Payment Voucher the way iCAFFE has them: the voucher's boxes and the boxes of one account line
// in a single run, Add puts the line in the grid, and Save posts the voucher. Against Ref. sets the amount off bill by
// bill; the smaller parts of a line (multiple TDS, the GST of an advance or of a bank's bill, the splits, a Fixed
// Deposit) open as windows.
import { useState } from 'react';
import { ListChecks, Pencil, Plus, Printer, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Button, Checkbox, DateInput, Input, Modal, NumberInput, SelectBox } from '@/components/ui';
import { ActionBar, Box, Btn, Field, Grid, Money, PartyNote, PostingTable, fmtDate, inr, todayIso } from '../../ui';
import { AttachDocs, ExcelButtons } from '../../extras';
import { Notice } from '../../VoucherDeskParts/sections/Notice';
import { editColumns } from '../../VoucherDeskParts/sections/editColumns';
import { isOn } from '../../MastersDeskParts/sections/MasterCrud';
import {
  AGAINST_REF, BANK_BILL_BOXES, CHALLAN_BOXES, DOCKET_SPLIT, FIXED_DEPOSIT_BOXES, INR, TDS_ROWS, amountOf, branchSplitOf, num, shortOf, sumOf, tdsOf,
} from '../voucherEntryBoxes';
import { AuditTrailWindow, BOX_GRID, BoxGrid, BoxesWindow, GstRows, RowsWindow, lockedGstHeads, withoutLockedGst } from './EntryParts';

const CHEQUE_KINDS = ['Normal', 'Not Over'];
const balanceText = (balance) => (balance ? inr(balance.balance) + ' ' + balance.side : '');
const TOTAL_BOXES = [['bookTotal', 'Book Total'], ['totalTds', 'Total TDS'], ['totalPaid', 'Total Paid'], ['tdsBalance', 'TDS Balance']];
const BILL_HEADINGS = ['Bill No', 'Branch', 'Division', 'Date', 'Bill Amt', 'Due Amt', 'Paid Amt', 'TDS', 'Short Amt', 'Match No', 'Post Balance As Excess Payment'];

// the due bills of the account: Paid Amt and TDS are typed against the ones this voucher settles
function BillRows({ form }) {
  const { line, billRange, setBillRange, setBill } = form;
  const amountBox = (bill, index, key) => <NumberInput id={`bl-${index}-${key}`} align="right" decimals={2} value={bill[key] ?? ''} onValueChange={(value) => setBill(index, key, value)} />;
  const tickBox = (bill, index, key, label) => <Checkbox id={`bl-${index}-${key}`} aria-label={label} checked={isOn(bill[key])} onCheckedChange={(checked) => setBill(index, key, checked === true ? 1 : 0)} />;
  return (
    <Box title="Against Ref." className="tw:bg-card" pad={8}>
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3">
        <div className="tw:w-[150px]"><Field label="From"><DateInput id="bl-from" value={billRange.from} onValueChange={(from) => setBillRange((range) => ({ ...range, from }))} /></Field></div>
        <div className="tw:w-[150px]"><Field label="To"><DateInput id="bl-to" value={billRange.to} onValueChange={(to) => setBillRange((range) => ({ ...range, to }))} /></Field></div>
        <Btn kind="primary" onClick={form.fetchBills}><ListChecks /> Fetch Due Bills</Btn>
      </div>
      <div className="tw:mt-2 tw:max-h-[240px] tw:overflow-auto">
        <table className="tw:w-full tw:min-w-[1000px] tw:border-collapse tw:text-entry">
          <thead><tr>{BILL_HEADINGS.map((heading) => <th key={heading} className="tw:border-b tw:border-border tw:bg-muted tw:px-1.5 tw:py-1 tw:text-left tw:font-bold">{heading}</th>)}</tr></thead>
          <tbody>
            {line.bills.map((bill, index) => (
              <tr key={(bill.voucherId || bill.billNo) + ':' + index}>
                <td className="tw:px-1.5 tw:py-0.5 tw:font-bold">{bill.billNo}</td>
                <td className="tw:px-1.5 tw:py-0.5">{bill.branch}</td>
                <td className="tw:px-1.5 tw:py-0.5">{bill.division}</td>
                <td className="tw:px-1.5 tw:py-0.5">{fmtDate(bill.date)}</td>
                <td className="tw:px-1.5 tw:py-0.5 tw:text-right">{inr(bill.billAmount)}</td>
                <td className="tw:px-1.5 tw:py-0.5 tw:text-right tw:font-bold">{inr(bill.dueAmount)}</td>
                <td className="tw:w-[120px] tw:px-1 tw:py-0.5">{amountBox(bill, index, 'paidAmount')}</td>
                <td className="tw:w-[110px] tw:px-1 tw:py-0.5">{amountBox(bill, index, 'tds')}</td>
                <td className="tw:px-1.5 tw:py-0.5"><span className="tw:inline-flex tw:items-center tw:gap-1.5">{tickBox(bill, index, 'isShort', 'Short Amt')} {isOn(bill.isShort) ? inr(shortOf(bill)) : ''}</span></td>
                <td className="tw:w-[110px] tw:px-1 tw:py-0.5"><Input id={`bl-${index}-matchNo`} data-allow-text="" maxLength={20} value={bill.matchNo || ''} onChange={(event) => setBill(index, 'matchNo', event.target.value)} /></td>
                <td className="tw:px-1.5 tw:py-0.5">{tickBox(bill, index, 'isExcess', 'Post Balance As Excess Payment')}</td>
              </tr>
            ))}
            {!line.bills.length && <tr><td colSpan={BILL_HEADINGS.length} className="tw:p-3 tw:text-center tw:text-muted-foreground">Fetch Due Bills to list the bills of the account</td></tr>}
          </tbody>
        </table>
      </div>
    </Box>
  );
}

// Cheque print: Normal, or Not Over an amount (printed under the crossing)
function ChequeWindow({ form }) {
  const [kind, setKind] = useState(CHEQUE_KINDS[0]);
  const [notOver, setNotOver] = useState('');
  const close = () => form.setWindowName('');
  const isNotOver = kind === CHEQUE_KINDS[1];
  const footer = <><Button variant="success" disabled={isNotOver && !(num(notOver) > 0)} onClick={() => form.printChequeLeaf(isNotOver ? notOver : 0)}>Print</Button><Button onClick={close}>Close</Button></>;
  return (
    <Modal open onClose={close} width={460} title="Cheque print" closeOnOutside={false} footer={footer}>
      <div className="tw:grid tw:grid-cols-2 tw:gap-3">
        <Field label="Cheque"><SelectBox id="cq-kind" options={CHEQUE_KINDS} value={kind} onValueChange={setKind} /></Field>
        <Field label="Amt"><NumberInput id="cq-notOver" align="right" decimals={2} disabled={!isNotOver} value={notOver} onValueChange={setNotOver} /></Field>
      </div>
      <div className="tw:mt-2 tw:text-entry tw:text-muted-foreground">The cheque is printed for a leaf of 202 x 92 mm. Print one on plain paper first and hold it against a leaf.</div>
    </Modal>
  );
}

// Cheque reversal: Post undoes the voucher on the reversal date; Delete takes the reversal out again
function ReversalWindow({ form }) {
  const { reversal } = form.loaded;
  const [date, setDate] = useState(todayIso());
  const close = () => form.setWindowName('');
  const footer = (
    <>
      <Button variant="success" disabled={Boolean(reversal)} onClick={() => form.changeReversal(date)}>Post</Button>
      <Button variant="destructive" disabled={!reversal} onClick={() => form.changeReversal(null)}>Delete</Button>
      <Button onClick={close}>Close</Button>
    </>
  );
  return (
    <Modal open onClose={close} width={460} title="Cheque reversal" closeOnOutside={false} footer={footer}>
      {reversal
        ? <div className="tw:text-entry tw:font-bold">Reversal {reversal.voucherNumber} dated {fmtDate(reversal.date)} is posted. Delete takes it out of the books.</div>
        : <div className="tw:w-[180px]"><Field label="Reversal Date" required><DateInput id="cr-date" value={date} onValueChange={setDate} /></Field></div>}
      {!reversal && <div className="tw:mt-2 tw:text-entry tw:text-muted-foreground">Post makes a second voucher on this date with every line the other way round; the amount shows as open again for the party.</div>}
    </Modal>
  );
}

// the windows of the line being typed
function LineWindows({ form }) {
  const { line, setLine, windowName, look } = form;
  const close = () => form.setWindowName('');
  const setPart = (key) => (value) => setLine((old) => ({ ...old, [key]: value }));
  const amount = amountOf(line);
  if (windowName === 'tdsRows') return <RowsWindow title="Multiple TDS" field={TDS_ROWS} rows={line.tdsRows} look={look} onChange={setPart('tdsRows')} onClose={close} />;
  if (windowName === 'docketSplit') return <RowsWindow title="Docket-wise" field={DOCKET_SPLIT} rows={line.docketSplit} look={look} total={amount} onChange={setPart('docketSplit')} onClose={close} />;
  if (windowName === 'branchSplit') return <RowsWindow title="Branch-wise" field={branchSplitOf(form.branchList)} rows={line.branchSplit} look={look} total={amount} onChange={setPart('branchSplit')} onClose={close} />;
  if (windowName === 'fixedDeposit') return <BoxesWindow title="Fixed Deposit" boxes={FIXED_DEPOSIT_BOXES} value={line.fixedDeposit} idPrefix="fd" onChange={setPart('fixedDeposit')} onClose={close} />;
  if (windowName === 'advanceGst') {
    // inside our own state the advance carries SGST + CGST, outside it IGST
    const locked = lockedGstHeads(form.ownStateCode, String(line.gstin || '').slice(0, 2));
    return (
      <Modal open onClose={close} width={720} title="GST on Advance" closeOnOutside={false} footer={<Button variant="success" onClick={close}>OK</Button>}>
        <GstRows idPrefix="ag" block={withoutLockedGst(line.advanceGst, locked)} ledgers={look.ledger} base={amount} locked={locked} onChange={setPart('advanceGst')} />
      </Modal>
    );
  }
  if (windowName === 'bankBill') {
    const locked = lockedGstHeads(form.ownStateCode, String(line.bankBill.placeOfSupply || '').slice(0, 2));
    return (
      <BoxesWindow title="Bank's Bill (GST)" boxes={BANK_BILL_BOXES} value={line.bankBill} idPrefix="bb" width={820} onChange={(block) => setPart('bankBill')(withoutLockedGst(block, lockedGstHeads(form.ownStateCode, String(block.placeOfSupply || '').slice(0, 2))))} onClose={close}>
        <div className="tw:mt-3"><GstRows idPrefix="bb" block={line.bankBill} ledgers={look.ledger} base={amount} locked={locked} onChange={setPart('bankBill')} /></div>
      </BoxesWindow>
    );
  }
  return null;
}

export function CashEntryScreen({ form }) {
  const { config, isPayment, header, line, loaded, totals, look } = form;
  const isForeign = line.currency !== INR;
  const isShownOnly = Boolean(loaded && loaded.isShownOnly);
  const shown = { voucherNumber: loaded ? loaded.voucherNumber : 'On Save', bookBalance: balanceText(form.bookBalance), state: line.state };
  const lockedBoxes = {
    branch: Boolean(loaded && loaded.hasBranch), exRate: !isForeign, fcAmount: !isForeign, amount: isForeign, docketNo: !form.isDocketOpen, tdsLedgerId: isOn(line.isMultiTds), tdsAmount: isOn(line.isMultiTds),
  };
  const valueOf = (box) => (box.of === 'header' ? header[box.key] : box.key === 'tdsAmount' && isOn(line.isMultiTds) ? tdsOf(line) : line[box.key]);
  const onChange = (box, value) => (box.of === 'header' ? form.setHeaderBox(box.key, value) : form.setLineBox(box.key, value));
  // the GSTIN box offers the GSTINs of the account's addresses; an account without one is typed
  const special = (box) => (box.type === 'gstin' && form.gstinChoices.length
    ? <SelectBox id="ve-gstin" options={form.gstinChoices.map((choice) => choice.gstin)} value={line.gstin || ''} onValueChange={form.pickGstin} placeholder="Select" clearable clearLabel="Select" />
    : box.type === 'gstin' ? <Input id="ve-gstin" data-allow-text="" maxLength={15} value={line.gstin || ''} onChange={(event) => form.setLineBox('gstin', event.target.value.toUpperCase())} /> : null);
  const onLeave = (box) => { if (['referenceNo', 'chqNo'].includes(box.key)) form.checkRepeat(box.key); };
  const windowButton = (name, label, isShown = true) => (isShown ? <Btn small onClick={() => form.setWindowName(name)}>{label}</Btn> : null);

  return (
    <Box title={config.title} className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        {loaded && loaded.isFromEarlierScreen && (
          <Notice tone="info">
            {isShownOnly ? 'This voucher was made on the earlier screen and its lines do not fit these boxes: it is shown as it was posted, and can be printed or deleted.' : 'This voucher was made on the earlier screen: its boxes are read back from what it posted. Check them before Modify.'}
          </Notice>
        )}
        {isShownOnly ? <PostingTable title="Accounts Information" lines={loaded.lines || []} /> : (
          <>
            <BoxGrid boxes={config.boxes} idPrefix="ve" look={look} valueOf={valueOf} onChange={onChange} shownOf={(box) => shown[box.key]} lockedOf={(box) => Boolean(lockedBoxes[box.key])} onLeave={onLeave} special={special} />
            <PartyNote b={form.party} />
            {isPayment && line.referenceType === 'TDS Payable' && (
              <BoxGrid boxes={CHALLAN_BOXES} idPrefix="ch" look={look} valueOf={(box) => line.challan[box.key] ?? ''} onChange={(box, value) => form.setLine((old) => ({ ...old, challan: { ...old.challan, [box.key]: value } }))} />
            )}
            {line.referenceType === AGAINST_REF && <BillRows form={form} />}
            <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
              <Btn kind="primary" onClick={form.add}><Plus /> {form.editAt >= 0 ? 'Update' : 'Add'}</Btn>
              {windowButton('tdsRows', 'Multiple TDS', isOn(line.isMultiTds))}
              {windowButton('advanceGst', 'GST on Advance', !isPayment && line.referenceType === 'Advance')}
              {windowButton('bankBill', "Bank's Bill (GST)", isPayment)}
              {windowButton('docketSplit', 'Docket-wise', isPayment)}
              {windowButton('branchSplit', 'Branch-wise', isPayment)}
              {windowButton('fixedDeposit', 'Fixed Deposit', isPayment && Boolean(form.party) && isOn(form.party.isFixedDeposit))}
              <ExcelButtons onFile={form.readSheet} onSample={form.downloadSample} />
              {form.notice && <span className="tw:text-entry tw:font-bold tw:text-warning">{form.notice}</span>}
            </div>
            <Grid title="Accounts Information" maxHeight={240} empty="Enter the account and amount above, then Add" rows={form.entries}
              cols={[
                ...editColumns({ onEdit: (entry, index) => form.editEntry(index), onDelete: (entry, index) => form.removeEntry(index) }),
                { label: 'Account Name', wrap: true, render: (entry) => <b>{form.nameOf(entry.ledgerId)}</b> },
                { label: 'Amount', right: true, render: (entry) => <Money v={amountOf(entry)} side={config.partySide} /> },
                { label: 'Reference type', render: (entry) => entry.referenceType },
                { label: 'Docket No', render: (entry) => entry.docketNo },
                { label: 'TDS Amt', right: true, render: (entry) => (tdsOf(entry) ? inr(tdsOf(entry)) : '') },
                { label: 'Bank Charge', right: true, render: (entry) => (num(entry.bankCharge) ? inr(entry.bankCharge) : '') },
                { label: 'Paid Amt', right: true, render: (entry) => (entry.bills.length ? inr(sumOf(entry.bills, (bill) => bill.paidAmount)) : '') },
              ]} />
            <BoxGrid boxes={config.closing} idPrefix="ve" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} />
            <div className={BOX_GRID.replace('tw:lg:grid-cols-4', 'tw:lg:grid-cols-5')}>
              {[...TOTAL_BOXES, ['balance', config.balanceLabel]].map(([key, label]) => (
                <Field key={key} label={label}><Input id={'vt-' + key} readOnly tabIndex={-1} className="tw:bg-muted tw:text-right tw:font-bold" value={inr(totals[key])} /></Field>
              ))}
            </div>
          </>
        )}
        <ActionBar note={form.message}>
          <Btn kind="save" onClick={form.save} disabled={Boolean(loaded) || form.isSaving}><Save /> Save</Btn>
          <Btn kind="save" onClick={form.save} disabled={!loaded || isShownOnly || form.isSaving}><Pencil /> Modify</Btn>
          <Btn kind="danger" onClick={form.remove} disabled={!loaded}><Trash2 /> Delete</Btn>
          <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={form.print} disabled={!loaded}><Printer /> Print</Btn>
          <Btn onClick={form.printDot} disabled={!loaded}><Printer /> Dot Matrix</Btn>
          <Btn onClick={form.printAdvice} disabled={!loaded || isShownOnly}><Printer /> Print advice</Btn>
          {isPayment && <Btn onClick={() => form.setWindowName('cheque')} disabled={!loaded || isShownOnly}><Printer /> Cheque print</Btn>}
          <Btn onClick={() => form.setWindowName('reversal')} disabled={!loaded}>Cheque reversal</Btn>
          <Btn onClick={() => form.setWindowName('audit')} disabled={!loaded}>Audit Trail</Btn>
        </ActionBar>
        {loaded && loaded.reversal && (
          <Notice tone="warn">Cheque reversal {loaded.reversal.voucherNumber} dated {fmtDate(loaded.reversal.date)} is posted for this voucher. Delete the reversal (Cheque reversal) before changing or deleting the voucher.</Notice>
        )}
        {loaded && (
          <div className="tw:text-[10.5px] tw:text-muted-foreground">
            {loaded.status} | Entered {loaded.createdByName ? 'by ' + loaded.createdByName + ' ' : ''}on {fmtDate(loaded.createdAt)}{loaded.modifiedBy ? ' | Modified by ' + loaded.modifiedBy + ' on ' + fmtDate(loaded.updatedAt) : ''}
            {loaded.rejectionReason ? ' | ' + loaded.rejectionReason : ''}
          </div>
        )}
        {loaded ? <AttachDocs voucherId={loaded.id} compact /> : <AttachDocs draftKey={form.draftKey} />}
      </div>
      <LineWindows form={form} />
      {form.windowName === 'audit' && loaded && <AuditTrailWindow voucherId={loaded.id} onClose={() => form.setWindowName('')} />}
      {form.windowName === 'cheque' && loaded && <ChequeWindow form={form} />}
      {form.windowName === 'reversal' && loaded && <ReversalWindow form={form} />}
    </Box>
  );
}
