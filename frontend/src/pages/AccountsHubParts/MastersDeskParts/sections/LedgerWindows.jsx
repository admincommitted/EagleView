// The windows and lists of Ledger Account (as on iCAFFE): Party Address, Beneficiary Bank Account, the opening balance
// entries, Credit Limit / Days, Business Type, Branch Visibility, Asset Details, Bank Details and the Audit Trail.
import { useEffect, useState } from 'react';
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { Button, Checkbox, Label, Modal, NumberInput } from '@/components/ui';
import { Btn, Field, fmtDate } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { BoxInput, FieldBox, RowsBox, blankOf, isBlank, isOn } from './MasterCrud';
import { ASSET_GRID, BANK_DETAIL_BOXES, BUSINESS_TYPES, DIVISIONS } from '../ledgerAccountBoxes';

const GRID = 'tw:grid tw:grid-cols-1 tw:items-end tw:gap-3 tw:sm:grid-cols-2 tw:lg:grid-cols-4';
const cellText = (row, key) => (key === 'isDefault' ? (isOn(row[key]) ? 'Yes' : '') : key === 'docDate' ? fmtDate(row[key]) : isBlank(row[key]) ? '' : String(row[key]));
const OkClose = ({ onOk, onClose }) => <><Button variant="success" onClick={onOk}>OK</Button><Button onClick={onClose}>Close</Button></>;

/**
 * One list of an account with its entry boxes on top: the rows are saved one by one as they are added or changed.
 * `numbered` gives a new row the next Sr No; `lockedKeys(row)` and `derive(row)` are the list's own behaviour
 * (the opening entries lock the amount of a foreign-currency entry and work it out).
 */
export function ChildList({ kind, ledger, boxes, columns, buttons = ['add', 'modify', 'delete', 'clear'], numbered, lockedKeys = () => [], derive = (row) => row, onChanged, idPrefix }) {
  const rows = ledger[kind] || [];
  const nextNumber = rows.reduce((last, row) => Math.max(last, Number(row[numbered]) || 0), 0) + 1;
  const blank = () => ({ ...blankOf(boxes), ...(numbered ? { [numbered]: nextNumber } : {}) });
  const [form, setForm] = useState(blank);
  const [isTouched, setIsTouched] = useState(false);
  const [message, setMessage] = useState('');
  const startRow = () => { setForm(blank()); setIsTouched(false); };
  // a list of another account starts on empty boxes
  useEffect(() => { startRow(); setMessage(''); }, [ledger.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // empty boxes follow the list: once a row is added or deleted, the next new row gets the next Sr No
  useEffect(() => { if (numbered && !isTouched) setForm((current) => (current.id ? current : { ...current, [numbered]: nextNumber })); }, [nextNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  const locked = lockedKeys(form);
  const setBox = (key, value) => { setIsTouched(true); setForm((current) => derive({ ...current, [key]: value })); };
  const clear = () => { startRow(); setMessage(''); };
  const done = async (note) => { setMessage(note); startRow(); await onChanged(); };
  const save = async () => {
    const missing = boxes.find((box) => box.required && isBlank(form[box.key]));
    if (missing) { setMessage('Enter ' + missing.label); return; }
    try {
      if (form.id) await accountsApi.mastersUpdateLedgerChild(ledger.id, kind, form.id, form); else await accountsApi.mastersAddLedgerChild(ledger.id, kind, form);
      await done(form.id ? 'Updated' : 'Saved');
    } catch (error) {
      setMessage('Not saved: ' + errorMessage(error));
    }
  };
  const remove = async () => {
    if (!form.id || !(await askConfirm({ title: 'Delete row', message: 'Delete this row?', okLabel: 'Delete', tone: 'danger' }))) return;
    try { await accountsApi.mastersDeleteLedgerChild(ledger.id, kind, form.id); await done('Deleted'); } catch (error) { setMessage('Not deleted: ' + errorMessage(error)); }
  };

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2.5">
      <div className={GRID}>
        {boxes.map((box) => (
          <FieldBox key={box.key} field={box}>
            <BoxInput id={idPrefix + '-' + box.key} field={box} value={form[box.key]} look={{}} form={form} disabled={locked.includes(box.key)} onChange={(value) => setBox(box.key, value)} />
          </FieldBox>
        ))}
      </div>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        {buttons.includes('add') && <Btn small kind="save" onClick={save} disabled={Boolean(form.id)}><Plus /> Add</Btn>}
        {buttons.includes('modify') && <Btn small kind="save" onClick={save} disabled={!form.id}><Pencil /> Modify</Btn>}
        {buttons.includes('delete') && <Btn small kind="danger" onClick={remove} disabled={!form.id}><Trash2 /> Delete</Btn>}
        {buttons.includes('clear') && <Btn small kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>}
        {message && <span className={/^(Saved|Updated|Deleted)/.test(message) ? 'tw:text-entry tw:font-bold tw:text-success' : 'tw:text-entry tw:font-bold tw:text-destructive'}>{message}</span>}
      </div>
      <div className="tw:max-h-[220px] tw:overflow-auto tw:rounded-md tw:border tw:border-border">
        <table className="tw:w-full tw:border-collapse tw:text-entry">
          <thead><tr>{columns.map(([key, label]) => <th key={key} className="tw:border-b tw:border-border tw:bg-muted tw:px-2 tw:py-1 tw:text-left tw:font-bold">{label}</th>)}</tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} onClick={() => { setForm({ ...blankOf(boxes), ...Object.fromEntries(Object.entries(row).filter(([, value]) => !isBlank(value))) }); setIsTouched(false); setMessage(''); }} className={'tw:cursor-pointer tw:hover:bg-accent/50' + (form.id === row.id ? ' tw:bg-accent' : '')}>
                {columns.map(([key]) => <td key={key} className="tw:border-b tw:border-border/50 tw:px-2 tw:py-1">{cellText(row, key)}</td>)}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={columns.length} className="tw:p-3 tw:text-center tw:text-muted-foreground">No rows</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ChildWindow({ title, onClose, ...list }) {
  return (
    <Modal open onClose={onClose} width={980} title={title} closeOnOutside={false} footer={<Button onClick={onClose}>Close</Button>}>
      <ChildList {...list} />
    </Modal>
  );
}

// Credit Limit / Days: a company-wide limit or one per branch, the common credit days, and the days of each division
export function CreditWindow({ form, branches, setField, onClose }) {
  const limitGrid = {
    key: 'creditLimits', label: 'Credit Limit', type: 'rows',
    cols: [
      { key: 'companyWide', label: 'Company Wide', type: 'bool' },
      { key: 'branchCode', label: 'Branch', type: 'select', options: branches.map((branch) => ({ value: branch.code, label: branch.name || branch.code })) },
      { key: 'limit', label: 'Credit Limit', type: 'number', dec: [10, 2] },
      { key: 'block', label: 'Block', type: 'bool' },
    ],
  };
  const days = form.creditDaysByDivision || [];
  const dayOf = (division) => days.find((row) => row.division === division) || { division };
  const setDay = (division, key, value) => setField('creditDaysByDivision', DIVISIONS.map((name) => (name === division ? { ...dayOf(name), [key]: value } : dayOf(name))));
  return (
    <Modal open onClose={onClose} width={900} title="Credit Limit / Days" closeOnOutside={false} footer={<Button variant="success" onClick={onClose}>OK</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <RowsBox field={limitGrid} rows={form.creditLimits || []} look={{}} onChange={(rows) => setField('creditLimits', rows)} />
        <div className="tw:max-w-[220px]">
          <Field label="Common Credit Days"><NumberInput id="cw-creditDays" align="right" decimals={0} value={form.creditDays ?? ''} onValueChange={(value) => setField('creditDays', value)} /></Field>
        </div>
        <table className="tw:w-full tw:border-collapse tw:text-entry">
          <thead><tr>{['Division', 'Credit Days (CC)', 'Credit Days (FF)', 'Grace Period'].map((head) => <th key={head} className="tw:border-b tw:border-border tw:px-2 tw:py-1 tw:text-left tw:font-bold">{head}</th>)}</tr></thead>
          <tbody>
            {DIVISIONS.map((division) => (
              <tr key={division}>
                <td className="tw:px-2 tw:py-1 tw:font-bold">{division}</td>
                {['daysCc', 'daysFf', 'grace'].map((key) => (
                  <td key={key} className="tw:px-1 tw:py-0.5"><NumberInput aria-label={division + ' ' + key} align="right" decimals={0} value={dayOf(division)[key] ?? ''} onValueChange={(value) => setDay(division, key, value)} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

export function BusinessTypeWindow({ form, setField, onClose }) {
  const picked = form.businessTypes || [];
  const toggle = (type, on) => setField('businessTypes', BUSINESS_TYPES.filter((name) => (name === type ? on : picked.includes(name))));
  return (
    <Modal open onClose={onClose} width={420} title="Business Type" closeOnOutside={false} footer={<Button variant="success" onClick={onClose}>OK</Button>}>
      <div className="tw:grid tw:grid-cols-2 tw:gap-2">
        {BUSINESS_TYPES.map((type) => (
          <Label key={type} className="tw:cursor-pointer"><Checkbox checked={picked.includes(type)} onCheckedChange={(checked) => toggle(type, checked === true)} /> {type}</Label>
        ))}
      </div>
    </Modal>
  );
}

// Branch Visibility: every branch sees the account, or only the ticked ones
export function BranchVisibilityWindow({ form, branches, setField, onClose }) {
  const visibility = form.branchVisibility && typeof form.branchVisibility === 'object' ? form.branchVisibility : { all: 1 };
  const all = visibility.all === undefined ? true : isOn(visibility.all);
  const picked = visibility.branches || [];
  const toggle = (code, on) => setField('branchVisibility', { all: 0, branches: branches.map((branch) => branch.code).filter((entry) => (entry === code ? on : picked.includes(entry))) });
  return (
    <Modal open onClose={onClose} width={420} title="Branch Visibility" closeOnOutside={false} footer={<Button variant="success" onClick={onClose}>OK</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-2">
        <Label className="tw:cursor-pointer tw:font-bold"><Checkbox checked={all} onCheckedChange={(checked) => setField('branchVisibility', checked === true ? { all: 1 } : { all: 0, branches: picked })} /> All Branches</Label>
        {branches.map((branch) => (
          <Label key={branch.code} className="tw:cursor-pointer"><Checkbox checked={all || picked.includes(branch.code)} disabled={all} onCheckedChange={(checked) => toggle(branch.code, checked === true)} /> {branch.name || branch.code}</Label>
        ))}
      </div>
    </Modal>
  );
}

export function AssetWindow({ form, setField, onClose }) {
  const [message, setMessage] = useState('');
  const ok = () => {
    const early = (form.assetDetails || []).findIndex((asset) => asset.purchaseDate && asset.putToUseDate && asset.putToUseDate < asset.purchaseDate);
    if (early >= 0) { setMessage('Row ' + (early + 1) + ': Put-to-use Date cannot be before Purchase Date'); return; }
    onClose();
  };
  return (
    <Modal open onClose={ok} width={1200} title="Asset Details" closeOnOutside={false} footer={<Button variant="success" onClick={ok}>OK</Button>}>
      <RowsBox field={ASSET_GRID} rows={form.assetDetails || []} look={{}} onChange={(rows) => setField('assetDetails', rows)} />
      {message && <div className="tw:mt-2 tw:text-entry tw:font-bold tw:text-destructive">{message}</div>}
    </Modal>
  );
}

export function BankDetailsWindow({ form, setField, onClose }) {
  const [message, setMessage] = useState('');
  const details = form.bankDetails && typeof form.bankDetails === 'object' ? form.bankDetails : {};
  const ok = () => {
    const missing = BANK_DETAIL_BOXES.find((box) => box.required && isBlank(details[box.key]));
    if (missing) { setMessage('Enter ' + missing.label); return; }
    if (String(details.gstin).length !== 15) { setMessage('GSTIN must be 15 characters'); return; }
    onClose();
  };
  return (
    <Modal open onClose={onClose} width={900} title="Bank Details" closeOnOutside={false} footer={<OkClose onOk={ok} onClose={onClose} />}>
      <div className={GRID}>
        {BANK_DETAIL_BOXES.map((box) => (
          <FieldBox key={box.key} field={box}>
            <BoxInput id={'bd-' + box.key} field={box} value={details[box.key]} look={{}} form={details} onChange={(value) => setField('bankDetails', { ...details, [box.key]: value })} />
          </FieldBox>
        ))}
      </div>
      {message && <div className="tw:mt-2 tw:text-entry tw:font-bold tw:text-destructive">{message}</div>}
    </Modal>
  );
}

export function AuditWindow({ ledgerId, onClose }) {
  const [trail, setTrail] = useState(null);
  useEffect(() => {
    const load = async () => { try { setTrail(await accountsApi.mastersLedgerAudit(ledgerId)); } catch { setTrail([]); } };
    load();
  }, [ledgerId]);
  return (
    <Modal open onClose={onClose} width={620} title="Audit Trail" footer={<Button onClick={onClose}>Close</Button>}>
      <table className="tw:w-full tw:border-collapse tw:text-entry">
        <thead><tr>{['When', 'Action', 'By'].map((head) => <th key={head} className="tw:border-b tw:border-border tw:px-2 tw:py-1 tw:text-left tw:font-bold">{head}</th>)}</tr></thead>
        <tbody>
          {(trail || []).map((line) => <tr key={line.id}><td className="tw:px-2 tw:py-1">{fmtDate(line.createdAt)}</td><td className="tw:px-2 tw:py-1">{line.action}</td><td className="tw:px-2 tw:py-1">{line.byUser}</td></tr>)}
          {trail && !trail.length && <tr><td colSpan={3} className="tw:p-3 tw:text-center tw:text-muted-foreground">No changes written yet</td></tr>}
        </tbody>
      </table>
    </Modal>
  );
}
