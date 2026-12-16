// TDS Schedule the way iCAFFE has it: the sections and their nature of payment come ready-made and are locked; a
// section is picked from the list and only its cut-off, the two rates, the limits and the dates are changed.
import { useEffect, useState } from 'react';
import { Pencil, RotateCcw } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { DateInput, Input, NumberInput } from '@/components/ui';
import { ActionBar, Box, Btn, Field, Grid, fmtDate, inr, lookup, todayIso } from '../../ui';
import { accountsApi } from '../../accountsApi';

// [key, name on the screen, digits before the point]
const AMOUNT_BOXES = [['cutOffAmount', 'Cut Off Amt', 8], ['rateHuf', 'Rate (HUF)', 5], ['rate', 'Rate (Other)', 5], ['invoiceLimit', 'Invoice Limit', 10], ['exemptionLimit', 'Max Limit', 10]];
const DATE_BOXES = [['effectiveFrom', 'Effective From'], ['effectiveTo', 'Effective To']];
const RATE_KEYS = ['rateHuf', 'rate'];
const blankSection = () => ({ section: '', name: '', cutOffAmount: '', rateHuf: '', rate: '', invoiceLimit: '', exemptionLimit: '', effectiveFrom: todayIso(), effectiveTo: todayIso() });
const isBlank = (value) => value === '' || value === null || value === undefined;
const fits = (text, digits) => String(text).split('.')[0].length <= digits;
const shown = (row, key) => (isBlank(row[key]) ? '' : RATE_KEYS.includes(key) ? Number(row[key]) : inr(row[key]));

const columns = [
  { label: 'Section', render: (row) => <b>{row.section}</b> },
  { label: 'Nature Of Payment', render: (row) => row.name },
  ...AMOUNT_BOXES.map(([key, label]) => ({ label, right: true, render: (row) => shown(row, key) })),
  ...DATE_BOXES.map(([key, label]) => ({ label, render: (row) => (row[key] ? fmtDate(row[key]) : '') })),
];

// the first thing that stops Modify, in the order of the boxes
function problemOf(form) {
  if (!form.id) return 'Pick a section from the list';
  const missing = [...AMOUNT_BOXES, ...DATE_BOXES].find(([key]) => isBlank(form[key]));
  if (missing) return 'Enter ' + missing[1];
  if (Number(form.exemptionLimit) < Number(form.invoiceLimit)) return 'Max Limit cannot be less than Invoice Limit';
  return '';
}

export function TdsScreen() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(blankSection);
  const [message, setMessage] = useState('');
  const setBox = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const load = async () => {
    try { setRows(await accountsApi.mastersTdsSchedule()); } catch (error) { setMessage('Not loaded: ' + errorMessage(error)); }
  };
  useEffect(() => { load(); }, []);

  const clear = () => { setForm(blankSection()); setMessage(''); };
  // a section that has no dates yet starts on today, like a new one
  const pick = (row) => { setForm({ ...blankSection(), ...Object.fromEntries(Object.entries(row).filter(([, value]) => !isBlank(value))) }); setMessage(''); };
  const modify = async () => {
    const problem = problemOf(form);
    setMessage(problem);
    if (problem) return;
    try {
      await accountsApi.mastersUpdateTdsSection(form.id, form);
      setMessage('Updated');
      lookup('tdsnatures', true);
      load();
    } catch (error) {
      setMessage('Not saved: ' + errorMessage(error));
    }
  };

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2.5">
      <Box title="TDS Schedule" className="tw:bg-card">
        <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-3 tw:sm:grid-cols-2 tw:lg:grid-cols-4">
          <Field label="Section"><Input id="tds-section" readOnly tabIndex={-1} maxLength={25} value={form.section} className="tw:bg-muted" /></Field>
          <Field label="Nature Of Payment" span={3}><Input id="tds-name" readOnly tabIndex={-1} maxLength={250} value={form.name} className="tw:bg-muted" /></Field>
          {AMOUNT_BOXES.map(([key, label, digits]) => (
            <Field key={key} label={label} required>
              <NumberInput id={'tds-' + key} align="right" decimals={2} value={form[key] ?? ''} onValueChange={(text) => { if (fits(text, digits)) setBox(key, text); }} />
            </Field>
          ))}
          {DATE_BOXES.map(([key, label]) => (
            <Field key={key} label={label} required>
              <DateInput id={'tds-' + key} value={form[key] ? String(form[key]).slice(0, 10) : ''} onValueChange={(day) => setBox(key, day)} />
            </Field>
          ))}
        </div>
      </Box>
      <ActionBar note={message}>
        <Btn kind="save" onClick={modify} disabled={!form.id}><Pencil /> Modify</Btn>
        <Btn kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>
      </ActionBar>
      <Grid
        title={'TDS Schedule (' + rows.length + ')'} maxHeight="calc(100vh - 380px)" minHeight={120}
        rows={rows} rowKey={(row) => row.id} activeKey={form.id} onRow={pick} cols={columns} empty="No TDS sections"
      />
    </div>
  );
}
