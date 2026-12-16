// One accounting master laid out the way the iCAFFE Accounts > Master screens are: the search boxes on top, the entry
// boxes in their order, the buttons, and the list of everything saved underneath. Which boxes a master has - their
// order, sizes, lists and what locks them - comes from the server (accounts-hub/masters/:kind/meta).
import { useEffect, useMemo, useState } from 'react';
import { Save, Pencil, Trash2, RotateCcw, Printer, Plus, Search, Power } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { Checkbox, DateInput, Input, Label, NumberInput, SelectBox } from '@/components/ui';
import { fmtDate, lookup, Box, Btn, ActionBar, Field, Grid, Badge, LedgerPicker, SuggestBox, Tabs } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { printReport } from '../../ReportsDeskParts/reportOutput';

const LOOKUP_TYPES = ['ledger', 'tdsnature', 'costcentre'];
const STAMP_KEYS = ['createdAt', 'updatedAt'];
export const isBlank = (value) => value === '' || value === null || value === undefined;
export const isOn = (value) => Boolean(Number(value));
const isActiveEntry = (row) => row.isActive === undefined || row.isActive === null || isOn(row.isActive);

// a box that another box switches off (the GST heads of a reimbursable charge)
const lockedBy = (field, form) => Boolean(field.lockWhen && String(form[field.lockWhen[0]] ?? '') === field.lockWhen[1]);
const emptyValueOf = (field) => (field.type === 'bool' ? 0 : field.type === 'rows' ? [] : field.def ?? '');
export const blankOf = (fields) => Object.fromEntries(fields.filter((field) => field.type !== 'derived').map((field) => [field.key, emptyValueOf(field)]));

// no more digits before the point than the box holds
const fitsNumber = (field, text) => !field.dec || String(text).replace('-', '').split('.')[0].length <= field.dec[0] - field.dec[1];
const cutText = (field, text) => {
  let cut = field.digits ? String(text).replace(/\D/g, '') : String(text);
  if (field.upper) cut = cut.toUpperCase();
  return field.max ? cut.slice(0, field.max) : cut;
};

const lookupName = (field, entry) => entry.name + (field.type === 'tdsnature' && entry.section ? ' (' + entry.section + ')' : '');

// what a saved value reads as in the list, the search and the print
function shownValue(field, value, look) {
  if (isBlank(value)) return '';
  if (!field) return String(value);
  if (field.type === 'bool') return isOn(value) ? 'Yes' : 'No';
  if (field.type === 'date') return fmtDate(value);
  if (field.type === 'rows') return String(value.length || '');
  if (LOOKUP_TYPES.includes(field.type)) {
    const entry = (look[field.type] || []).find((option) => String(option.id) === String(value));
    return entry ? lookupName(field, entry) : '#' + value;
  }
  if (field.type === 'number') return Number(value).toLocaleString('en-IN');
  return String(value);
}
const cellOf = (key, row, fieldByKey, look) => (STAMP_KEYS.includes(key) ? fmtDate(row[key]) : shownValue(fieldByKey[key], row[key], look));

export function BoxInput({ field, value, onChange, look, form, disabled, suggestions, id }) {
  if (field.type === 'derived') {
    const picked = (look.sac || []).find((sac) => String(sac.code) === String(form[field.of] || ''));
    return <Input id={id} readOnly tabIndex={-1} value={picked ? picked.description || '' : ''} className="tw:bg-muted" />;
  }
  if (field.locked) return <Input id={id} readOnly tabIndex={-1} value={isBlank(value) ? 'Auto' : value} className="tw:bg-muted" />;
  if (field.type === 'bool') {
    return (
      <Label className="tw:h-7 tw:cursor-pointer">
        <Checkbox id={id} checked={isOn(value)} disabled={disabled} onCheckedChange={(checked) => onChange(checked === true ? 1 : 0)} /> {field.label}
      </Label>
    );
  }
  if (field.type === 'select') {
    return <SelectBox id={id} options={field.options} value={value || ''} onValueChange={onChange} placeholder="Select" disabled={disabled} clearable={!field.required} clearLabel="Select" />;
  }
  if (field.type === 'date') return <DateInput id={id} value={value ? String(value).slice(0, 10) : ''} onValueChange={onChange} disabled={disabled} />;
  if (field.type === 'number') {
    return (
      <NumberInput
        id={id} align="right" disabled={disabled} decimals={field.dec ? field.dec[1] : undefined} value={value ?? ''}
        onValueChange={(text) => { if (fitsNumber(field, text)) onChange(text); }}
      />
    );
  }
  if (LOOKUP_TYPES.includes(field.type)) {
    const list = (look[field.type] || []).map((entry) => ({ id: entry.id, name: lookupName(field, entry), groupName: entry.groupName || '' }));
    return <LedgerPicker id={id} list={list} value={value || ''} disabled={disabled} onChange={(picked) => onChange(picked || '')} placeholder={list.length ? 'Type to search' : 'No entries yet'} />;
  }
  if (field.type === 'sac') {
    return (
      <SuggestBox
        id={id} text={value || ''} disabled={disabled} onText={(text) => onChange(cutText(field, text))} onPick={(sac) => onChange(cutText(field, sac.code))}
        items={look.sac || []} getKey={(sac) => sac.code} getLabel={(sac) => sac.code + ' ' + (sac.description || '')} getSub={(sac) => sac.description || ''} placeholder="Type to search"
      />
    );
  }
  if (field.type === 'suggest') {
    return (
      <SuggestBox
        id={id} text={value || ''} disabled={disabled} onText={(text) => onChange(cutText(field, text))} onPick={(text) => onChange(cutText(field, text))}
        items={suggestions} getKey={(text) => text} getLabel={(text) => text} placeholder="Type or pick"
      />
    );
  }
  return <Input id={id} data-allow-text="" maxLength={field.max} disabled={disabled} value={value ?? ''} onChange={(event) => onChange(cutText(field, event.target.value))} />;
}

// the grid inside an entry (TDS Party: lower-rate certificates): a line of boxes per row, Add under it
export function RowsBox({ field, rows, onChange, look }) {
  const setCell = (index, key, value) => onChange(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)));
  return (
    <Box title={field.label} pad={0} className="tw:bg-card">
      <div className="tw:overflow-x-auto">
        <table className="tw:w-full tw:min-w-[900px] tw:border-collapse tw:text-entry">
          <thead>
            <tr>
              {field.cols.map((column) => <th key={column.key} className="tw:border-b tw:border-border tw:px-1.5 tw:py-1 tw:text-left tw:font-bold">{column.label}{column.required && <span className="tw:text-destructive"> *</span>}</th>)}
              <th className="tw:w-8 tw:border-b tw:border-border" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {field.cols.map((column) => (
                  <td key={column.key} className="tw:px-1 tw:py-0.5 tw:align-middle">
                    <BoxInput id={`mr-${field.key}-${index}-${column.key}`} field={column} value={row[column.key]} look={look} form={row} onChange={(value) => setCell(index, column.key, value)} />
                  </td>
                ))}
                <td className="tw:px-1">
                  <Btn small kind="ghost" title="Delete row" onClick={() => onChange(rows.filter((entry, rowIndex) => rowIndex !== index))}><Trash2 /></Btn>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={field.cols.length + 1} className="tw:p-2.5 tw:text-center tw:text-muted-foreground">No rows</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="tw:border-t tw:border-border/60 tw:p-1.5">
        <Btn small onClick={() => onChange([...rows, blankOf(field.cols)])}><Plus /> Add</Btn>
      </div>
    </Box>
  );
}

const missingBox = (fields, entry) => fields.find((field) => field.required && (isBlank(entry[field.key]) || (field.type === 'rows' && !entry[field.key].length)));

// the first thing that stops a Save, in the order of the boxes
function problemOf(meta, form) {
  const missing = missingBox(meta.fields, form);
  if (missing) return 'Enter ' + missing.label;
  for (const field of meta.fields.filter((entry) => entry.type === 'rows')) {
    const rows = form[field.key] || [];
    for (let index = 0; index < rows.length; index += 1) {
      const missingCell = missingBox(field.cols, rows[index]);
      if (missingCell) return `${field.label} row ${index + 1}: enter ${missingCell.label}`;
    }
  }
  return '';
}

export function MasterCrud({ kind }) {
  const [meta, setMeta] = useState(null);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({});
  const [look, setLook] = useState({});
  const [searches, setSearches] = useState({});
  const [message, setMessage] = useState('');

  const loadRows = async () => {
    try {
      setRows(await accountsApi.hubMasterRows(kind));
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  useEffect(() => {
    const start = async () => {
      try {
        const masterMeta = await accountsApi.hubMasterMeta(kind);
        setMeta(masterMeta);
        setForm(blankOf(masterMeta.fields));
        loadRows();
        const types = new Set(masterMeta.fields.flatMap((field) => [field.type, ...(field.cols || []).map((column) => column.type)]));
        const [ledger, tdsnature, costcentre, sac] = await Promise.all([
          types.has('ledger') ? lookup('ledgers') : [],
          types.has('tdsnature') ? lookup('tdsnatures') : [],
          types.has('costcentre') ? lookup('costcentres') : [],
          types.has('sac') || types.has('derived') ? lookup('sac') : [],
        ]);
        setLook({ ledger, tdsnature, costcentre, sac });
      } catch (error) {
        setMessage(errorMessage(error));
      }
    };
    start();
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const fieldByKey = useMemo(() => Object.fromEntries((meta ? meta.fields : []).map((field) => [field.key, field])), [meta]);
  // what a "type or pick" box offers: what earlier entries hold, then the ready-made choices
  const suggestionsOf = (field) => [...new Set([...rows.map((row) => row[field.key]).filter((value) => !isBlank(value)).map(String), ...(field.seed || [])])];

  if (!meta) return <Box className="tw:bg-card"><span className="tw:text-muted-foreground">{message || 'Loading'}</span></Box>;

  const loaded = Boolean(form.id);
  const has = (button) => meta.buttons.includes(button);
  const clear = () => { setForm(blankOf(meta.fields)); setMessage(''); };
  const pick = (row) => { setForm({ ...blankOf(meta.fields), ...row }); setMessage(''); };
  const setBox = (field, value) => setForm((current) => {
    const next = { ...current, [field.key]: value };
    // a box that this one switches off is emptied with it
    for (const other of meta.fields) if (other.lockWhen && other.lockWhen[0] === field.key && lockedBy(other, next)) next[other.key] = emptyValueOf(other);
    return next;
  });

  const save = async () => {
    setMessage('');
    const problem = problemOf(meta, form);
    if (problem) { setMessage(problem); return; }
    try {
      await accountsApi.hubSaveMaster(kind, form);
      setMessage(loaded ? 'Updated' : 'Saved');
      if (!loaded) setForm(blankOf(meta.fields));
      loadRows();
    } catch (error) {
      setMessage('Not saved: ' + errorMessage(error));
    }
  };
  const remove = async () => {
    if (!loaded || !(await askConfirm({ title: 'Delete entry', message: 'Delete this entry?', okLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await accountsApi.hubDeleteMaster(kind, form.id);
      setMessage('Deleted');
      setForm(blankOf(meta.fields));
      loadRows();
    } catch (error) {
      setMessage('Not deleted: ' + errorMessage(error));
    }
  };
  // an entry switched off before this screen had no Active tick can be switched back on
  const switchOn = async () => {
    try {
      await accountsApi.hubSaveMaster(kind, { ...form, isActive: 1 });
      setForm((current) => ({ ...current, isActive: 1 }));
      setMessage('Updated');
      loadRows();
    } catch (error) {
      setMessage('Not saved: ' + errorMessage(error));
    }
  };

  const gridKeys = meta.grid || meta.fields.filter((field) => !['rows', 'derived'].includes(field.type)).slice(0, 7).map((field) => field.key);
  const labelOf = (key) => meta.gridLabels[key] || (fieldByKey[key] ? fieldByKey[key].label : { enteredBy: 'Entered By', modifiedBy: 'Modified By', createdAt: 'Entered Date', updatedAt: 'Modified Date' }[key] || key);
  const shown = rows.filter((row) => meta.search.every((search, index) => {
    const typed = String(searches[index] || '').toLowerCase();
    return !typed || search.keys.some((key) => cellOf(key, row, fieldByKey, look).toLowerCase().includes(typed));
  }));
  const print = () => printReport({
    title: meta.title, period: '', scope: 'All', totals: {}, totalKeys: [],
    cols: gridKeys.map((key) => ({ key, label: labelOf(key) })),
    rows: shown.map((row) => Object.fromEntries(gridKeys.map((key) => [key, cellOf(key, row, fieldByKey, look)]))),
  });

  const boxes = meta.fields.filter((field) => field.type !== 'rows');
  const grids = meta.fields.filter((field) => field.type === 'rows');
  const hasOwnSwitch = Boolean(fieldByKey.disabled);

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2.5">
      {meta.search.length > 0 && (
        <Box className="tw:bg-card">
          <div className="tw:grid tw:grid-cols-1 tw:gap-3 tw:sm:grid-cols-2 tw:lg:grid-cols-4">
            {meta.search.map((search, index) => (
              <Field key={search.label} label={search.label}>
                <Input
                  data-allow-text="" leftIcon={Search} maxLength={search.max} value={searches[index] || ''}
                  onChange={(event) => setSearches((current) => ({ ...current, [index]: event.target.value }))}
                />
              </Field>
            ))}
          </div>
        </Box>
      )}
      <Box
        className="tw:bg-card" title={meta.title}
        right={loaded && !hasOwnSwitch && !isActiveEntry(form) && <><Badge tone="muted">Switched off</Badge><Btn small onClick={switchOn}><Power /> Switch on</Btn></>}
      >
        <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-3 tw:sm:grid-cols-2 tw:lg:grid-cols-4">
          {boxes.map((field) => (
            <FieldBox key={field.key} field={field}>
              <BoxInput
                id={'mf-' + field.key} field={field} value={form[field.key]} look={look} form={form}
                disabled={lockedBy(field, form)} suggestions={field.type === 'suggest' ? suggestionsOf(field) : null}
                onChange={(value) => setBox(field, value)}
              />
            </FieldBox>
          ))}
        </div>
        {grids.map((field) => (
          <div key={field.key} className="tw:mt-3">
            <RowsBox field={field} rows={form[field.key] || []} look={look} onChange={(list) => setBox(field, list)} />
          </div>
        ))}
        {meta.audit && (
          <div className="tw:mt-3 tw:grid tw:grid-cols-2 tw:gap-3 tw:lg:grid-cols-4">
            <Field label="Entered By"><Input readOnly tabIndex={-1} value={form.enteredBy || ''} className="tw:bg-muted" /></Field>
            <Field label="Entered Date"><Input readOnly tabIndex={-1} value={loaded ? fmtDate(form.createdAt) : ''} className="tw:bg-muted" /></Field>
            <Field label="Modified By"><Input readOnly tabIndex={-1} value={form.modifiedBy || ''} className="tw:bg-muted" /></Field>
            <Field label="Modified Date"><Input readOnly tabIndex={-1} value={loaded && form.modifiedBy ? fmtDate(form.updatedAt) : ''} className="tw:bg-muted" /></Field>
          </div>
        )}
      </Box>
      <ActionBar note={message}>
        {has('save') && <Btn kind="save" onClick={save} disabled={loaded}><Save /> Save</Btn>}
        {has('modify') && <Btn kind="save" onClick={save} disabled={!loaded}><Pencil /> Modify</Btn>}
        {has('delete') && <Btn kind="danger" onClick={remove} disabled={!loaded}><Trash2 /> Delete</Btn>}
        {has('clear') && <Btn kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>}
        {has('print') && <Btn kind="plain" onClick={print} disabled={!shown.length}><Printer /> {meta.printLabel}</Btn>}
      </ActionBar>
      <Grid
        title={meta.title + ' (' + shown.length + ')'}
        maxHeight="calc(100vh - 380px)" minHeight={120}
        rows={shown} rowKey={(row) => row.id} activeKey={form.id} onRow={pick}
        empty={rows.length ? 'No entry matches the search' : 'No entries yet - fill the boxes above and Save'}
        cols={gridKeys.map((key) => ({ label: labelOf(key), right: fieldByKey[key] && fieldByKey[key].type === 'number', render: (row) => cellOf(key, row, fieldByKey, look) }))}
      />
    </div>
  );
}

// a tick box carries its own name; every other box has its label on top, and a heading starts a new line of boxes
export function FieldBox({ field, children }) {
  const box = field.type === 'bool' ? <div className="tw:flex tw:min-w-0 tw:items-end">{children}</div> : <Field label={field.label} required={field.required}>{children}</Field>;
  if (!field.group) return box;
  return (
    <>
      <div className="tw:col-span-full tw:border-b tw:border-border/60 tw:pb-0.5 tw:text-[11px] tw:font-extrabold tw:tracking-wider tw:text-head tw:uppercase">{field.group}</div>
      {box}
    </>
  );
}

// GST Charges has three parts on one screen: the charges, the airline-wise eAirway Bill charges and the invoice templates
const GST_CHARGE_PARTS = [
  { id: 'gstcharges', label: 'GST Charges' },
  { id: 'awbcharges', label: 'eAirway Bill Charges (Airline wise)' },
  { id: 'chargetemplates', label: 'Invoice Charge Template' },
];
export function GstChargesScreen() {
  const [part, setPart] = useState('gstcharges');
  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2.5">
      <Tabs tabs={GST_CHARGE_PARTS} value={part} onChange={setPart} />
      <MasterCrud key={part} kind={part} />
    </div>
  );
}
