// Ledger Account the way iCAFFE has it: the choice between a Personal A/c (the account of a party) and a Ledger A/c,
// the account's boxes, the opening balance entries, the TDS details, and a row of buttons that open its windows
// (credit limit / days, party address, bank, business type, branch visibility, audit trail). The list on the left
// finds and opens an account.
import { useEffect, useState } from 'react';
import { Pencil, Power, RotateCcw, Save, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, Input, Label, SelectBox } from '@/components/ui';
import { ActionBar, Box, Btn, Field, LedgerPicker, SuggestBox, fmtDate, inr } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { balanceText } from '../mastersData';
import useLedgerAccount from '../hooks/useLedgerAccount';
import {
  ADDRESS_BOXES, ADDRESS_COLUMNS, ASSET_RATE_BOXES, BANK_BOXES, BANK_COLUMNS, CREDIT_MODES, DEDUCTEE_TYPES, EXEMPTION_GRID, GROUP_TYPE_NAME, MSME_BOXES,
  OPENING_BOXES, OPENING_COLUMNS, PARTY_TYPES, TICK_BOXES, accountKindOf, creditDaysOfAgreement, netOpening, partyTypeOf,
} from '../ledgerAccountBoxes';
import { BoxInput, FieldBox, RowsBox, isOn } from './MasterCrud';
import { AssetWindow, AuditWindow, BankDetailsWindow, BranchVisibilityWindow, BusinessTypeWindow, ChildList, ChildWindow, CreditWindow } from './LedgerWindows';
import { ListPanel, TWO_PANE, listRowClass } from './masterParts';

const FLAG_OPTIONS = [{ value: 'msme', label: 'MSME' }, { value: 'blacklisted', label: 'Blacklisted' }, { value: 'nogstin', label: 'No GSTIN' }, { value: 'inactive', label: 'Inactive' }];
const GRID = 'tw:grid tw:grid-cols-1 tw:items-end tw:gap-3 tw:sm:grid-cols-2 tw:lg:grid-cols-4';
const PARTY_SEARCH_FROM = 2;
const SEARCH_DELAY_MS = 250;
const CODE_LENGTH = 10;
// PAN and TAN take capital letters and digits only
const codeText = (typed) => typed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
const locked = (id, value) => <Input id={id} readOnly tabIndex={-1} value={value} className="tw:bg-muted" />;

function AccountList({ account, onOpen }) {
  const { list, query, setQuery, groupFilter, setGroupFilter, flag, setFlag, groups, pathOf, selectedId } = account;
  const tools = (
    <div className="tw:grid tw:grid-cols-[1fr_110px] tw:gap-1.5">
      <SelectBox value={groupFilter} onValueChange={setGroupFilter} options={groups.map((group) => ({ value: group.id, label: pathOf(group) }))} placeholder="All groups" clearable clearLabel="All groups" />
      <SelectBox value={flag} onValueChange={setFlag} options={FLAG_OPTIONS} placeholder="All" clearable clearLabel="All" />
    </div>
  );
  return (
    <ListPanel title="Accounts" count={list.rows.length + (list.total > list.rows.length ? ' of ' + list.total : '')} search={query} onSearch={setQuery} placeholder="Name, code, GSTIN or PAN" tools={tools}>
      {list.rows.map((ledger) => (
        <div key={ledger.id} onClick={() => onOpen(ledger.id)} className={cn(listRowClass(String(selectedId) === String(ledger.id)), Number(ledger.isActive) === 0 && 'tw:opacity-55')}>
          <div className="tw:flex tw:justify-between tw:gap-2">
            <span className="tw:truncate tw:text-[11.5px] tw:font-bold">{ledger.name}</span>
            <span className="tw:text-[11px] tw:font-bold tw:whitespace-nowrap">{ledger.balance ? inr(ledger.balance, 0) + ' ' + ledger.side : '-'}</span>
          </div>
          <div className="tw:flex tw:items-center tw:gap-1 tw:overflow-hidden tw:text-[10px] tw:whitespace-nowrap tw:text-muted-foreground">
            {Number(ledger.isBlacklisted) ? <Badge variant="danger">Blacklisted</Badge> : null}{ledger.msmeNo ? <Badge variant="info">MSME</Badge> : null}
            <span className="tw:truncate">{[ledger.accountCode, ledger.groupName, ledger.gstin].filter(Boolean).join(' | ')}</span>
          </div>
        </div>
      ))}
      {!list.rows.length && <div className="tw:p-5 tw:text-center tw:text-[11.5px] tw:text-muted-foreground">{query || groupFilter || flag ? 'No account matches' : 'No accounts yet'}</div>}
    </ListPanel>
  );
}

// Select Party (a Personal A/c is the account of a party) / Select Account (a Ledger A/c is opened from here)
function SelectBoxOfKind({ account, personal }) {
  const { form, allLedgers } = account;
  const [text, setText] = useState('');
  const [parties, setParties] = useState([]);
  useEffect(() => { setText(form.id ? form.name : ''); }, [form.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!personal || form.id || text.trim().length < PARTY_SEARCH_FROM) return undefined;
    let current = true;
    const timer = setTimeout(async () => {
      try { const found = await accountsApi.mastersPartySearch(text.trim()); if (current) setParties(found || []); } catch { /* the list stays as it was */ }
    }, SEARCH_DELAY_MS);
    return () => { current = false; clearTimeout(timer); };
  }, [text, personal, form.id]);
  const pickParty = async (party) => {
    setText(party.name);
    try {
      // one party, one account: an account of this name is opened instead of a second one being made
      const same = ((await accountsApi.mastersLedgers({ q: party.name, limit: 20 })).rows || []).find((ledger) => ledger.name.trim().toLowerCase() === String(party.name).trim().toLowerCase());
      if (same) { account.setNote('Account for this party already exists.'); account.showLedger(same.id); return; }
    } catch { /* the Save itself still refuses a second account of the same name */ }
    account.setForm((current) => ({ ...current, partyId: party.id, name: current.name || party.name, partyType: current.partyType || partyTypeOf(party) }));
  };
  if (personal) {
    return (
      <SuggestBox
        id="la-party" text={text} onText={(typed) => { setText(typed); if (!form.id) account.setField('partyId', ''); }} disabled={Boolean(form.id)}
        items={parties} getKey={(party) => party.id} getLabel={(party) => party.name} onPick={pickParty} placeholder="Type the party name"
      />
    );
  }
  return (
    <SuggestBox
      id="la-party" text={text} onText={setText} items={allLedgers} getKey={(ledger) => ledger.id} getLabel={(ledger) => ledger.name} getSub={(ledger) => ledger.groupName || ''}
      onPick={(ledger) => account.showLedger(ledger.id)} placeholder="Type the account name"
    />
  );
}

export function LedgerScreen() {
  const account = useLedgerAccount();
  const branches = useMyBranches().list;
  const [note, setNote] = useState('');
  const [windowName, setWindowName] = useState('');
  // a Clear or a change of kind starts the Select Party / Select Account box again
  const [round, setRound] = useState(0);
  const { form, info, selectedId, group, groups, pathOf, setField, tdsSections, allLedgers } = account;
  const kind = accountKindOf(form, account.isParty);
  const personal = kind !== 'Ledger';
  const saved = Boolean(selectedId && info);
  const groupPathText = group ? pathOf(group) : '';
  const isAssetGroup = /fixed asset/i.test(groupPathText);
  const isBankGroup = Boolean(group) && (group.subType === 'Bank' || /bank/i.test(groupPathText));
  const look = { tdsnature: tdsSections, ledger: allLedgers };
  const box = (field, disabled) => (
    <FieldBox key={field.key} field={field}>
      <BoxInput id={'la-' + field.key} field={field} value={form[field.key]} look={look} form={form} disabled={disabled} onChange={(value) => setField(field.key, value)} />
    </FieldBox>
  );
  const startAgain = (nextKind) => { account.clear(nextKind); setNote(''); setRound((current) => current + 1); };
  const choose = (nextKind) => { if (nextKind !== kind) startAgain(nextKind); };
  const save = () => { setNote(''); account.save(); };
  // the windows of the party's addresses and bank accounts keep their rows with the account, so it has to be saved first
  const openWindow = (name, needsSaved) => { if (needsSaved && !saved) { setNote('Save the account first'); return; } setNote(''); setWindowName(name); };
  const setAgreement = (value) => account.setForm((current) => ({ ...current, msmeAgreement: value, creditDays: creditDaysOfAgreement(value) ?? current.creditDays }));
  // an account without entries keeps the opening balance it was given before the entries existed
  const net = saved && info.openings.length ? netOpening(info.openings) : { amount: Number(form.openingBalance) || 0, side: form.balanceType || 'Dr' };
  const openingLocks = (row) => (isOn(row.isForeign) ? ['amount'] : ['currency', 'exRate', 'fcAmount']);
  const openingDerive = (row) => (isOn(row.isForeign)
    ? { ...row, amount: row.fcAmount === '' ? '' : (Math.round((Number(row.exRate) || 1) * (Number(row.fcAmount) || 0) * 100) / 100).toFixed(2) }
    : { ...row, currency: 'INR', exRate: 1, fcAmount: '' });
  const changed = info && (info.modifiedByName || info.updatedAt !== info.createdAt);

  return (
    <div className={TWO_PANE}>
      <AccountList account={account} onOpen={(id) => { setNote(''); account.showLedger(id); }} />
      <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2.5">
        <Box title="Ledger Account" className="tw:bg-card">
          <div role="radiogroup" aria-label="Kind of account" className="tw:mb-3 tw:flex tw:flex-wrap tw:gap-4">
            {[['Personal', 'Personal A/c'], ['Ledger', 'Ledger A/c']].map(([value, label]) => (
              <Label key={value} className="tw:cursor-pointer tw:font-bold">
                <input type="radio" name="la-kind" checked={kind === value} onChange={() => choose(value)} /> {label}
              </Label>
            ))}
          </div>
          <div className={GRID}>
            <Field label={personal ? 'Select Party' : 'Select Account'} required={personal} span={2}><SelectBoxOfKind key={(form.id || 'new') + ':' + round} account={{ ...account, setNote }} personal={personal} /></Field>
            {personal && box({ key: 'partyType', label: 'Account Type', type: 'select', options: PARTY_TYPES })}
            <Field label="Account Name" required span={2}>
              <Input id="la-name" data-allow-text="" maxLength={100} value={form.name || ''} onChange={(event) => setField('name', event.target.value)} />
            </Field>
            <Field label="Under Group" required span={2}>
              <LedgerPicker id="la-groupId" list={groups.map((entry) => ({ id: entry.id, name: pathOf(entry) }))} value={form.groupId || ''} onChange={(id) => setField('groupId', id || '')} placeholder="Type the group name" />
            </Field>
            <Field label="Group Type">{locked('la-groupType', group ? GROUP_TYPE_NAME[group.nature] || '' : '')}</Field>
            <Field label="Group Sub Type">{locked('la-groupSubType', group ? group.subType || 'None' : '')}</Field>
            <Field label="Current Balance">{locked('la-balance', saved ? balanceText(info.balance, info.side) : '')}</Field>
            {box({ key: 'monthlyBudget', label: 'Monthly Budget', type: 'number', dec: [11, 2] }, personal)}
            {personal && box({ key: 'creditMode', label: 'Credit Mode', type: 'select', options: CREDIT_MODES })}
            {personal && box({ key: 'accountCode', label: 'A/C Code', type: 'text', max: 20, upper: true })}
            {personal && box({ key: 'dealingBranch', label: 'Dealing Branch', type: 'select', options: branches.map((branch) => ({ value: branch.code, label: branch.name || branch.code })) })}
            {isAssetGroup && ASSET_RATE_BOXES.map((field) => box(field))}
            {TICK_BOXES.filter((field) => personal || field.key !== 'isBlacklisted').map((field) => box(field))}
            {!personal && box({ key: 'isTdsAccount', label: 'Is TDS Account', type: 'bool' })}
            {personal && isOn(form.isBlacklisted) && (
              <Field label="Reason for Blacklisting" required span={4}>
                <Input id="la-blacklistReason" data-allow-text="" maxLength={500} value={form.blacklistReason || ''} onChange={(event) => setField('blacklistReason', event.target.value)} />
              </Field>
            )}
            <Field label="PAN Number"><Input id="la-pan" data-allow-text="" value={form.pan || ''} onChange={(event) => setField('pan', codeText(event.target.value))} /></Field>
            <Field label="TAN"><Input id="la-tan" data-allow-text="" value={form.tan || ''} onChange={(event) => setField('tan', codeText(event.target.value))} /></Field>
            {box({ key: 'isMsme', label: 'MSME', type: 'bool' })}
            {isOn(form.isMsme) && MSME_BOXES.map((field) => (field.key === 'msmeAgreement'
              ? <FieldBox key={field.key} field={field}><BoxInput id="la-msmeAgreement" field={field} value={form.msmeAgreement} look={look} form={form} onChange={setAgreement} /></FieldBox>
              : box(field)))}
          </div>
        </Box>

        <Box title="Opening Balance Entry" className="tw:bg-card">
          {saved
            ? <ChildList kind="openings" ledger={info} boxes={OPENING_BOXES} columns={OPENING_COLUMNS} buttons={['add', 'delete']} lockedKeys={openingLocks} derive={openingDerive} onChanged={account.refresh} idPrefix="ob" />
            : <div className="tw:text-entry tw:text-muted-foreground">The opening balance is entered document by document once the account is saved.</div>}
          <div className="tw:mt-2.5 tw:max-w-[240px]"><Field label="Net Opening Balance">{locked('la-netOpening', saved ? balanceText(net.amount, net.side) : '')}</Field></div>
        </Box>

        <Box title="TDS Details" className="tw:bg-card">
          <div className={GRID}>
            {box({ key: 'isTdsApplicable', label: 'Apply TDS', type: 'bool' })}
            {isOn(form.isTdsApplicable) && box({ key: 'tdsNatureId', label: 'TDS Section', type: 'tdsnature', required: true })}
            {isOn(form.isTdsApplicable) && box({ key: 'deducteeType', label: 'Account Type', type: 'select', options: DEDUCTEE_TYPES })}
            {box({ key: 'isTdsExempt', label: 'Exempt TDS', type: 'bool' })}
            {box({ key: 'partyTdsLedgerId', label: 'Party TDS A/c', type: 'ledger' })}
          </div>
          {isOn(form.isTdsExempt) && <div className="tw:mt-3"><RowsBox field={EXEMPTION_GRID} rows={form.tdsExemptions || []} look={look} onChange={(rows) => setField('tdsExemptions', rows)} /></div>}
        </Box>

        <ActionBar note={note || account.msg}>
          {personal && <Btn onClick={() => openWindow('credit')}>Credit Limit/Days</Btn>}
          <Btn onClick={() => openWindow('address', true)}>Party Address</Btn>
          <Btn onClick={() => openWindow('bank', true)}>Party Bank Details</Btn>
          <Btn onClick={() => openWindow('business')}>Business Type</Btn>
          <Btn onClick={() => openWindow('visibility')}>Branch Visibility</Btn>
          {isAssetGroup && <Btn onClick={() => openWindow('asset')}>Asset Details</Btn>}
          {isBankGroup && <Btn onClick={() => openWindow('bankDetails')}>Bank Details</Btn>}
          <Btn onClick={() => openWindow('audit', true)}>Audit Trail</Btn>
          {saved && Number(form.isActive) === 0 && <Btn onClick={() => { setNote(''); account.switchOn(); }}><Power /> Switch on</Btn>}
          <Btn kind="save" onClick={save} disabled={Boolean(selectedId)}><Save /> Save</Btn>
          <Btn kind="save" onClick={save} disabled={!selectedId}><Pencil /> Modify</Btn>
          <Btn kind="danger" onClick={account.remove} disabled={!selectedId}><Trash2 /> Delete</Btn>
          <Btn kind="clear" onClick={() => startAgain(kind)}><RotateCcw /> Clear</Btn>
        </ActionBar>
        {saved && (
          <div className="tw:text-[10.5px] tw:text-muted-foreground">
            Entered {info.createdByName ? 'by ' + info.createdByName + ' ' : ''}on {fmtDate(info.createdAt)}
            {changed ? ' | Modified ' + (info.modifiedByName ? 'by ' + info.modifiedByName + ' ' : '') + 'on ' + fmtDate(info.updatedAt) : ''}
          </div>
        )}
      </div>

      {windowName === 'credit' && <CreditWindow form={form} branches={branches} setField={setField} onClose={() => setWindowName('')} />}
      {windowName === 'business' && <BusinessTypeWindow form={form} setField={setField} onClose={() => setWindowName('')} />}
      {windowName === 'visibility' && <BranchVisibilityWindow form={form} branches={branches} setField={setField} onClose={() => setWindowName('')} />}
      {windowName === 'asset' && <AssetWindow form={form} setField={setField} onClose={() => setWindowName('')} />}
      {windowName === 'bankDetails' && <BankDetailsWindow form={form} setField={setField} onClose={() => setWindowName('')} />}
      {windowName === 'audit' && saved && <AuditWindow ledgerId={selectedId} onClose={() => setWindowName('')} />}
      {windowName === 'address' && saved && <ChildWindow title="Party Address" kind="addresses" ledger={info} boxes={ADDRESS_BOXES} columns={ADDRESS_COLUMNS} numbered="srNo" onChanged={account.refresh} idPrefix="pa" onClose={() => setWindowName('')} />}
      {windowName === 'bank' && saved && <ChildWindow title="Beneficiary Bank Account" kind="banks" ledger={info} boxes={BANK_BOXES} columns={BANK_COLUMNS} numbered="srNo" onChanged={account.refresh} idPrefix="bk" onClose={() => setWindowName('')} />}
    </div>
  );
}
