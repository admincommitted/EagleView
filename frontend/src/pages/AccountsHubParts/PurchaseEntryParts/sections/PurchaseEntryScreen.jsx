// A purchase bill the way iCAFFE lays it out: the bill's boxes on top (party, address, invoice no and dates), one line
// of boxes with Add / Submit, the grid of the lines, then TDS, narration and the totals. The same screen draws the
// Trade and the Non Trade Invoice, their Reverse Charges versions and the Credit Note tab of each.
import { useState } from 'react';
import { ClipboardList, Pencil, Plus, Printer, RotateCcw, Save, ScanText, Trash2 } from 'lucide-react';
import { Button, Checkbox, FileButton, Input, Label, Modal, NumberInput, SelectBox } from '@/components/ui';
import { ActionBar, Box, Btn, Field, Grid, LedgerPicker, Money, PartyNote, SuggestBox, fmtDate, inr } from '../../ui';
import { AttachDocs, ExcelButtons } from '../../extras';
import { Notice } from '../../VoucherDeskParts/sections/Notice';
import { editColumns } from '../../VoucherDeskParts/sections/editColumns';
import { isOn } from '../../MastersDeskParts/sections/MasterCrud';
import { INR, num } from '../../VoucherEntryParts/voucherEntryBoxes';
import { AuditTrailWindow, BOX_GRID, BoxGrid, GstRows, withoutLockedGst } from '../../VoucherEntryParts/sections/EntryParts';
import {
  CREDIT_NOTE, FC_GST_BOXES, OUTPUT_BOXES, PURCHASE_SCREENS, RECEIVABLE_BOXES, TDS_BOXES, closingBoxes, headerBoxes, inFc, lineAmount, lineFcAmount, lineBoxes,
} from '../purchaseEntryBoxes';

const Shown = ({ id, label, value }) => (
  <Field label={label}><Input id={id} readOnly tabIndex={-1} className="tw:bg-muted tw:text-right tw:font-bold" value={value} /></Field>
);
const money = (value) => (num(value) ? <Money v={num(value)} /> : '');

function lineColumns(form, isTrade) {
  const edit = editColumns({ onEdit: (line, index) => form.editLine(index), onDelete: (line, index) => form.removeLine(index) });
  const gst = [
    { label: 'SGST', right: true, render: (line) => money(line.sgstAmount) }, { label: 'CGST', right: true, render: (line) => money(line.cgstAmount) }, { label: 'IGST', right: true, render: (line) => money(line.igstAmount) },
  ];
  if (!isTrade) {
    return [
      ...edit, { label: 'Item', render: (line) => line.itemName }, { label: 'Account Name', wrap: true, render: (line) => <b>{form.ledgerName(line.ledgerId)}</b> }, { label: 'SAC', render: (line) => line.sac },
      { label: 'Qty', right: true, render: (line) => line.quantity }, { label: 'Rate', right: true, render: (line) => money(line.rate) }, { label: 'Amount', right: true, render: (line) => <Money v={lineAmount(line)} /> }, ...gst,
      { label: 'Docket No', render: (line) => line.docketNo }, { label: 'Cost Center', render: (line) => form.costCentreName(line.costCentreId) },
    ];
  }
  return [
    ...edit, { label: 'Charge', wrap: true, render: (line) => <b>{line.chargeName}</b> }, { label: 'Pay/Rec', render: (line) => (line.payRec === 'Rec' ? 'Rec.' : 'Pay.') }, { label: 'SAC', render: (line) => line.sac },
    { label: 'Docket No', render: (line) => line.docketNo }, { label: 'Qty', right: true, render: (line) => line.quantity }, { label: 'Rate', right: true, render: (line) => money(line.rate) },
    { label: 'Curr', render: (line) => (line.currency === INR ? '' : line.currency + ' @ ' + line.exRate) }, { label: 'Amount', right: true, render: (line) => <Money v={lineAmount(line)} /> }, ...gst,
    { label: 'Hold', render: (line) => (isOn(line.isHold) ? 'Yes' : '') }, { label: 'Narration', wrap: true, render: (line) => line.narration },
  ];
}

/** The Provisional Cost Sheet of the docket: its charges with their buy rates; the ticked ones come into the bill. */
function CostSheetWindow({ sheet, onAdd, onClose }) {
  const [ticked, setTicked] = useState({});
  const picked = sheet.lines.filter((row, index) => ticked[index]);
  const footer = <><Button variant="success" disabled={!picked.length} onClick={() => onAdd(picked)}>Add to bill</Button><Button onClick={onClose}>Close</Button></>;
  return (
    <Modal open onClose={onClose} width={860} title={'Provisional Cost Sheet - ' + sheet.jobNo} closeOnOutside={false} footer={footer}>
      {!sheet.lines.length && <div className="tw:text-entry tw:font-bold">No charge with a buy rate on the sheet of this docket.</div>}
      {sheet.lines.length > 0 && (
        <table className="tw:w-full tw:border-collapse tw:text-entry">
          <thead><tr>{['', 'Charge', 'Qty', 'Buy Rate', 'Cur', 'Ex.Rate', 'Buy (INR)', 'Cost booked', 'From'].map((heading) => <th key={heading} className="tw:border-b tw:border-border tw:px-1.5 tw:py-1 tw:text-left tw:font-bold">{heading}</th>)}</tr></thead>
          <tbody>
            {sheet.lines.map((row, index) => (
              <tr key={index}>
                <td className="tw:px-1.5 tw:py-0.5"><Checkbox id={'cs-' + index} aria-label={'Take ' + row.charge} checked={Boolean(ticked[index])} onCheckedChange={(checked) => setTicked((old) => ({ ...old, [index]: checked === true }))} /></td>
                <td className="tw:px-1.5 tw:py-0.5 tw:font-bold">{row.charge}</td>
                <td className="tw:px-1.5 tw:py-0.5">{row.qty}</td>
                <td className="tw:px-1.5 tw:py-0.5">{row.buyRate}</td>
                <td className="tw:px-1.5 tw:py-0.5">{row.currency}</td>
                <td className="tw:px-1.5 tw:py-0.5">{row.exRate}</td>
                <td className="tw:px-1.5 tw:py-0.5">{inr(row.buyInr)}</td>
                <td className="tw:px-1.5 tw:py-0.5">{num(row.actualCost) ? inr(row.actualCost) : ''}</td>
                <td className="tw:px-1.5 tw:py-0.5">{row.from}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

export function PurchaseEntryScreen({ form }) {
  const { screen, kind, header, line, loaded, totals, look } = form;
  const { title, isTrade, isRcm } = PURCHASE_SCREENS[screen];
  const isCreditNote = kind === CREDIT_NOTE;
  const isShownOnly = Boolean(loaded && loaded.isFromEarlierScreen);
  const shown = {
    voucherNumber: loaded ? loaded.voucherNumber : '*******', partyGstin: header.partyGstin, stateName: header.stateName, stateCode: header.stateCode, previousInvoiceDate: fmtDate(header.previousInvoiceDate),
    amount: lineAmount(line) ? inr(lineAmount(line)) : '', fcAmount: lineFcAmount(line) ? lineFcAmount(line).toFixed(2) : '',
    ...Object.fromEntries(['sgst', 'cgst', 'igst'].map((head) => [head + 'Fc', inFc(line, line[head + 'Amount']) ? inFc(line, line[head + 'Amount']).toFixed(2) : ''])),
  };
  const isTradeBill = isTrade && !isCreditNote;
  const showsFc = isTrade && isOn(line.isFc) && line.currency !== INR;
  const charges = look.charges.filter((charge) => (charge.chargeType === 'Reimbursable') === (line.chargeKind === 'Other'));
  const previousBills = form.vendorBills.map((bill) => ({ value: bill.id, label: [bill.billNo || bill.voucherNumber, fmtDate(bill.billDate || bill.date), 'open ' + inr(bill.left)].join(' | ') }));

  // the boxes that are drawn in their own way: the party, its address, the previous invoice, the charge, the item
  const special = (box) => {
    if (box.type === 'party') return <LedgerPicker id="pe-partyLedgerId" list={look.creditors} value={header.partyLedgerId || ''} onChange={(picked) => form.setHeaderBox('partyLedgerId', picked || '')} placeholder={look.creditors.length ? 'Type the vendor' : 'No creditor accounts yet'} />;
    if (box.type === 'address') {
      if (!form.addresses.length) return <Input id="pe-address" data-allow-text="" maxLength={250} value={header.address || ''} onChange={(event) => form.pickAddress(event.target.value)} />;
      return <SelectBox id="pe-address" options={form.addresses.map((address) => address.text)} value={header.address || ''} onValueChange={form.pickAddress} placeholder="Select" />;
    }
    if (box.type === 'previous') return <SelectBox id="pe-previousVoucherId" options={previousBills} value={header.previousVoucherId || ''} onValueChange={form.pickPrevious} placeholder="Select" disabled={isOn(header.isWithoutPrevious) || !header.partyLedgerId} clearable clearLabel="Select" />;
    if (box.type === 'charge') {
      return (
        <SuggestBox id="pl-chargeName" text={line.chargeName || ''} onText={(typed) => form.setLineBox('chargeName', typed.slice(0, 100))} items={charges} getKey={(charge) => charge.id} getLabel={(charge) => charge.chargeName}
          getSub={(charge) => [charge.sacCode && 'SAC ' + charge.sacCode, num(charge.gstRate) ? 'GST ' + num(charge.gstRate) + '%' : ''].filter(Boolean).join(' - ')} onPick={form.pickCharge} placeholder="Type the charge" />
      );
    }
    if (box.type === 'item') {
      return <SuggestBox id="pl-itemName" text={line.itemName || ''} onText={(typed) => form.setLineBox('itemName', typed.slice(0, 50))} items={look.items} getKey={(item) => item.id} getLabel={(item) => item.itemName} getSub={(item) => item.itemCode || ''} onPick={form.pickItem} placeholder="Type the item" />;
    }
    return null;
  };
  const lockedHeader = { branch: Boolean(loaded && header.branch), previousInvoiceDate: true };
  const lockedLine = { exRate: line.currency === INR, isFc: line.currency === INR, basis: !isOn(line.isMaster) };
  const gstBlock = withoutLockedGst(line, form.lockedGst);
  const setGst = (block) => form.setLine((old) => ({ ...old, ...Object.fromEntries(Object.entries(block).filter(([key]) => /^(sgst|cgst|igst)(LedgerId|Rate|Amount)$/.test(key))) }));
  const tdsRows = isOn(header.hasTds2) ? [0, 1] : [0];

  return (
    <Box title={isCreditNote ? title + ' - Credit Note' : title} className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        {isShownOnly && <Notice tone="info">This bill was made on the earlier screen: it is shown as it was posted. It can be printed or deleted here; to change it, delete it and enter it again.</Notice>}
        {isRcm && <Notice tone="info">Reverse charge: the vendor is paid without the GST. The GST is booked as input credit and as a liability of ours.</Notice>}
        <BoxGrid boxes={headerBoxes(screen, kind)} idPrefix="pe" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} shownOf={(box) => shown[box.key]}
          lockedOf={(box) => Boolean(lockedHeader[box.key])} special={special} onLeave={(box) => { if (box.key === 'invoiceNo') form.checkRepeat(); }} />
        <PartyNote b={form.party} />
        {form.notice && <Notice tone="info">{form.notice}</Notice>}
        {isShownOnly ? (
          <Grid title="Posted" maxHeight={260} rows={loaded.postedLines}
            cols={[
              { label: 'Account Name', wrap: true, render: (posted) => <b>{posted.ledgerName}</b> }, { label: 'Debit', right: true, render: (posted) => (posted.dc === 'Dr' ? <Money v={posted.amount} side="Dr" /> : '') },
              { label: 'Credit', right: true, render: (posted) => (posted.dc === 'Cr' ? <Money v={posted.amount} side="Cr" /> : '') }, { label: 'Remarks', wrap: true, render: (posted) => posted.remarks || '' },
            ]} />
        ) : (
          <>
            <Box className="tw:bg-card" pad={8}>
              <BoxGrid boxes={lineBoxes(screen, kind)} idPrefix="pl" look={look} valueOf={(box) => line[box.key]} onChange={(box, value) => form.setLineBox(box.key, value)} shownOf={(box) => shown[box.key]}
                lockedOf={(box) => Boolean(lockedLine[box.key])} special={special} />
              {showsFc && <div className="tw:mt-3"><BoxGrid boxes={FC_GST_BOXES} idPrefix="pl" look={look} valueOf={() => ''} onChange={() => {}} shownOf={(box) => shown[box.key]} /></div>}
              {!isTrade && (
                <div className="tw:mt-3 tw:flex tw:flex-col tw:gap-2">
                  <GstRows idPrefix="pg" block={gstBlock} ledgers={look.ledger} base={lineAmount(line)} locked={form.lockedGst} onChange={setGst} />
                  {isRcm && <BoxGrid boxes={OUTPUT_BOXES} idPrefix="pl" look={look} valueOf={(box) => gstBlockOut(line, form.lockedGst, box)} onChange={(box, value) => form.setLineBox(box.key, value)} lockedOf={(box) => form.lockedGst.includes(box.head)} />}
                </div>
              )}
              <div className="tw:mt-3 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
                <Btn kind="primary" onClick={form.add}><Plus /> Add</Btn>
                <Btn kind="primary" onClick={form.submit} disabled={form.editAt < 0}><Pencil /> Submit</Btn>
                <ExcelButtons onFile={form.readSheet} onSample={form.downloadSample} />
                {isTradeBill && <Btn onClick={form.openCostSheet}><ClipboardList /> Provisional Cost Sheet</Btn>}
                {isTradeBill && (
                  <FileButton accept=".pdf,.jpg,.jpeg,.png" onFiles={(files) => form.readBill(files[0])} variant="secondary" size="lg" className="tw:font-bold" disabled={form.isReading}>
                    <ScanText className="tw:size-3.5" /> {form.isReading ? 'Reading...' : 'Read OCR'}
                  </FileButton>
                )}
              </div>
            </Box>
            <Grid title={isTrade ? 'Charges' : 'Accounts'} maxHeight={260} empty="Enter a line above, then Add" rows={form.lines} cols={lineColumns(form, isTrade)} />
            <Box title="TDS" className="tw:bg-card" pad={8}>
              <div className="tw:flex tw:flex-col tw:gap-2.5">
                {tdsRows.map((index) => (
                  <BoxGrid key={index} boxes={TDS_BOXES.map((box) => (index ? { ...box, label: '2nd ' + box.label } : box))} idPrefix={'pt' + index} look={look} valueOf={(box) => header.tds[index][box.key]}
                    onChange={(box, value) => form.setTdsBox(index, box.key, value)} />
                ))}
                <Label className="tw:h-7 tw:w-fit tw:cursor-pointer"><Checkbox id="pe-hasTds2" checked={isOn(header.hasTds2)} onCheckedChange={(checked) => form.setHeaderBox('hasTds2', checked === true ? '1' : '0')} /> 2nd TDS</Label>
                {isTradeBill && <BoxGrid boxes={RECEIVABLE_BOXES} idPrefix="pr" look={look} valueOf={(box) => header.tdsReceivable[box.key]} onChange={(box, value) => form.setReceivableBox(box.key, value)} />}
              </div>
            </Box>
            <BoxGrid boxes={closingBoxes(screen, kind)} idPrefix="pe" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} />
            <div className={BOX_GRID}>
              <Shown id="px-sgst" label="SGST" value={inr(totals.sgst)} />
              <Shown id="px-cgst" label="CGST" value={inr(totals.cgst)} />
              <Shown id="px-igst" label="IGST" value={inr(totals.igst)} />
              <Shown id="px-total" label="Total" value={inr(totals.total)} />
              {isTradeBill && (
                <Field label="Invoice Amount"><NumberInput id="pe-invoiceAmount" align="right" decimals={2} value={header.invoiceAmount ?? ''} onValueChange={(value) => form.setHeaderBox('invoiceAmount', value)} /></Field>
              )}
              {isTradeBill && (
                <Field label="Discount"><NumberInput id="pe-discount" align="right" decimals={2} value={header.discount ?? ''} onValueChange={(value) => form.setHeaderBox('discount', value)} /></Field>
              )}
              <div className="tw:flex tw:min-w-0 tw:items-end">
                <Label className="tw:h-7 tw:cursor-pointer"><Checkbox id="pe-isRoundOff" checked={isOn(header.isRoundOff)} onCheckedChange={(checked) => form.setHeaderBox('isRoundOff', checked === true ? '1' : '0')} /> Round Off</Label>
              </div>
              <Shown id="px-roundOff" label="Round off Amt" value={inr(totals.roundOff)} />
              <Shown id="px-grandTotal" label="Grand Total" value={inr(totals.grandTotal)} />
              {isTrade && totals.fc && <Shown id="px-totalFc" label={'Total (FC) ' + totals.fc.currency} value={totals.fc.total.toFixed(2)} />}
              {isTrade && totals.fc && <Shown id="px-grandTotalFc" label={'Grand Total (FC) ' + totals.fc.currency} value={totals.fc.grandTotal.toFixed(2)} />}
            </div>
          </>
        )}
        <ActionBar note={form.message}>
          <Btn kind="save" onClick={form.save} disabled={Boolean(loaded) || form.isSaving}><Save /> Save</Btn>
          <Btn kind="save" onClick={form.save} disabled={!loaded || isShownOnly || form.isSaving}><Pencil /> Modify</Btn>
          <Btn kind="danger" onClick={form.remove} disabled={!loaded}><Trash2 /> Delete</Btn>
          <Btn kind="clear" onClick={() => form.startNew()}><RotateCcw /> Clear</Btn>
          <Btn onClick={form.print} disabled={!loaded}><Printer /> Print</Btn>
          <Btn onClick={() => form.setWindowName('audit')} disabled={!loaded}>Audit Trail</Btn>
        </ActionBar>
        {loaded && (
          <div className="tw:text-[10.5px] tw:text-muted-foreground">
            {loaded.status} | Entered {loaded.createdByName ? 'by ' + loaded.createdByName + ' ' : ''}on {fmtDate(loaded.createdAt)}{loaded.modifiedBy ? ' | Modified by ' + loaded.modifiedBy + ' on ' + fmtDate(loaded.updatedAt) : ''}
            {loaded.rejectionReason ? ' | ' + loaded.rejectionReason : ''}
          </div>
        )}
        {loaded ? <AttachDocs voucherId={loaded.id} compact /> : <AttachDocs draftKey={form.draftKey} />}
      </div>
      {form.windowName === 'audit' && loaded && <AuditTrailWindow voucherId={loaded.id} onClose={() => form.setWindowName('')} />}
      {form.costSheet && <CostSheetWindow sheet={form.costSheet} onAdd={form.addSheetLines} onClose={() => form.setCostSheet(null)} />}
    </Box>
  );
}

// an output account of a head that is switched off shows nothing
const gstBlockOut = (line, locked, box) => (locked.includes(box.head) ? '' : line[box.key]);
