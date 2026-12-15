// TDS Payable Updation the way iCAFFE has it: Query finds the TDS payment vouchers, one is selected, its challan boxes
// are filled, Search lists the deductions, and the ones ticked are saved against the challan.
import { Check, Eraser, Printer, Save, Search, Trash2 } from 'lucide-react';
import { Checkbox, DateInput, Input } from '@/components/ui';
import { ActionBar, Box, Btn, Grid, LedgerPicker, fmtDate, inr } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { CHALLAN_BOXES, FOOT_BOXES, GRID_COLUMNS, QUERY_BOXES, SEARCH_BOXES, VOUCHER_COLUMNS } from '../tdsUpdationBoxes';

const plainCell = (column, row) => (column.type === 'date' ? fmtDate(row[column.key]) : column.type === 'money' ? inr(row[column.key]) : row[column.key]);
const money = (value) => Number(value || 0).toFixed(2);

// TDS Account: every TDS ledger with a tick, and one tick for all of them
function AccountList({ form }) {
  const { accounts } = form.look;
  const picked = form.filters.tdsLedgerIds;
  return (
    <div id="tu-accounts" className="tw:flex tw:max-h-[92px] tw:w-full tw:flex-col tw:gap-1 tw:overflow-y-auto tw:rounded-md tw:border tw:border-input tw:bg-background tw:px-2 tw:py-1.5 tw:text-entry">
      {accounts.length > 1 && (
        <label className="tw:flex tw:items-center tw:gap-2 tw:font-semibold">
          <Checkbox aria-label="All TDS accounts" checked={picked.length === accounts.length} onCheckedChange={(checked) => form.allAccounts(checked === true)} /> All
        </label>
      )}
      {accounts.map((account) => (
        <label key={account.id} className="tw:flex tw:items-center tw:gap-2">
          <Checkbox aria-label={account.name} checked={picked.includes(account.id)} onCheckedChange={(checked) => form.toggleAccount(account.id, checked === true)} /> {account.name}
        </label>
      ))}
      {!accounts.length && <span className="tw:text-muted-foreground">No TDS ledger under Duties &amp; Taxes</span>}
    </div>
  );
}

export function TdsUpdationScreen({ form }) {
  const { picked, filters, amounts } = form;
  const querySpecial = (box) => (box.type === 'bank'
    ? <LedgerPicker id="tu-bankLedgerId" list={form.look.books} value={form.query.bankLedgerId} onChange={(id) => form.setQueryBox('bankLedgerId', id || '')} placeholder="Type the bank" />
    : null);
  const searchSpecial = (box) => {
    if (box.type === 'accounts') return <AccountList form={form} />;
    if (box.type === 'unit') {
      return <LedgerPicker key={filters.scope} id="tu-unit" list={form.units} value={filters.unit} disabled={!filters.scope || filters.scope === 'Company'} onChange={(id) => form.setFilter('unit', id || '')}
        placeholder={filters.scope === 'Company' || !filters.scope ? 'Whole company' : 'Type to search'} />;
    }
    if (box.type === 'party') return <LedgerPicker id="tu-partyLedgerId" list={form.look.ledgers} value={filters.partyLedgerId} onChange={(id) => form.setFilter('partyLedgerId', id || '')} placeholder="Type the party" />;
    return null;
  };
  const shownOf = (box) => {
    if (['tdsAmount', 'balance', 'adjusted'].includes(box.key)) return picked ? money(box.key === 'tdsAmount' ? picked.tdsAmount : amounts[box.key]) : '';
    return picked ? (box.key === 'voucherDate' ? fmtDate(picked.voucherDate) : picked[box.key]) : '';
  };

  const voucherColumns = [
    { label: 'Select', w: 64, render: (row) => <Btn small kind={picked && picked.voucherId === row.voucherId ? 'primary' : 'plain'} title={'Select ' + row.voucherNo} onClick={() => form.pick(row)} disabled={form.isBusy}><Check /></Btn> },
    ...VOUCHER_COLUMNS.map((column) => ({ label: column.label, right: column.type === 'money', render: (row) => plainCell(column, row) })),
  ];
  const lineCell = (column, row) => {
    const edit = form.edits[row.key] || {};
    if (column.type === 'adjust') {
      return <Input id={'tu-adj-' + row.key} aria-label={'Adj. Amount of ' + row.voucherNumber} inputMode="decimal" className="tw:h-7 tw:w-[104px] tw:text-right" disabled={!edit.ticked} value={edit.adjusted ?? ''}
        onChange={(event) => form.setLine(row.key, 'adjusted', event.target.value.replace(/[^0-9.]/g, ''))} />;
    }
    if (column.type === 'effective') return <DateInput id={'tu-eff-' + row.key} value={edit.effectiveDate || ''} onValueChange={(value) => form.setLine(row.key, 'effectiveDate', value)} disabled={!edit.ticked} wrapperClassName="tw:w-[128px]" />;
    return plainCell(column, row);
  };
  const lineColumns = [
    { label: <Checkbox id="tu-all" aria-label="Select all" checked={form.isAllTicked} onCheckedChange={(checked) => form.tickAll(checked === true)} />, w: 44,
      render: (row) => <Checkbox aria-label={'Select ' + row.voucherNumber} checked={Boolean(form.edits[row.key] && form.edits[row.key].ticked)} onCheckedChange={(checked) => form.tick(row.key, checked === true)} /> },
    ...GRID_COLUMNS.map((column) => ({ label: column.label, right: column.type === 'money', wrap: column.key === 'partyName', render: (row) => lineCell(column, row) })),
    // a line the challan holds can be taken out of it
    { label: '', w: 44, render: (row) => (row.flag === 'T' && picked ? <Btn small kind="danger" title={'Delete ' + row.voucherNumber + ' from the challan'} onClick={() => form.removeLine(row)} disabled={form.isBusy}><Trash2 /></Btn> : null) },
  ];
  const found = form.vouchers;

  return (
    <Box title="TDS Payable Updation" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <BoxGrid boxes={QUERY_BOXES} idPrefix="tu" look={form.look} valueOf={(box) => form.query[box.key]} special={querySpecial} onChange={(box, value) => form.setQueryBox(box.key, value)} />
        <ActionBar note={form.note.query}>
          <Btn kind="primary" onClick={form.runQuery} disabled={form.isBusy}><Search /> Query</Btn>
        </ActionBar>
        <Grid title={<span id="tu-found">{found ? (found.count > found.rows.length ? 'Details - first ' + found.rows.length + ' of ' + found.count : 'Details (' + found.count + ')') : 'Details'}</span>} maxHeight={170}
          rows={found ? found.rows : []} rowKey={(row) => row.voucherId} activeKey={picked ? picked.voucherId : undefined} cols={voucherColumns}
          empty={found ? 'No TDS payment voucher in these dates' : 'Give the dates of the TDS payment and press Query'} />

        <BoxGrid boxes={CHALLAN_BOXES} idPrefix="tc" look={form.look} valueOf={(box) => form.challan[box.key]} shownOf={shownOf} onChange={(box, value) => form.setChallanBox(box.key, value)} />

        <BoxGrid boxes={SEARCH_BOXES} idPrefix="ts" look={form.look} valueOf={(box) => filters[box.key]} special={searchSpecial} onChange={(box, value) => form.setFilter(box.key, value)} />
        <ActionBar note={form.note.search}>
          <Btn kind="primary" onClick={form.search} disabled={form.isBusy}><Search /> Search</Btn>
        </ActionBar>
        <Grid title={<span id="tu-lines">{'TDS deducted (' + form.rows.length + ')'}</span>} maxHeight={330} rows={form.rows} rowKey={(row) => row.key} cols={lineColumns}
          empty={picked ? 'Pick the TDS Account and the dates, then Search' : 'Select a TDS payment voucher above, or Search the deductions'} />

        <BoxGrid boxes={FOOT_BOXES} idPrefix="tf" look={form.look} valueOf={(box) => form.print[box.key]} shownOf={() => money(amounts.gridBalance)} onChange={(box, value) => form.setPrintBox(box.key, value)} />
        <ActionBar note={form.note.save}>
          <Btn kind="save" onClick={form.save} disabled={form.isBusy}><Save /> Save</Btn>
          <Btn kind="clear" onClick={form.clear} disabled={form.isBusy}><Eraser /> Clear</Btn>
          <Btn onClick={form.printPaper} disabled={form.isBusy}><Printer /> Print</Btn>
        </ActionBar>
      </div>
    </Box>
  );
}
