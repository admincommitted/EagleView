import { Checkbox, DateInput, Field, Input, NumberInput, SelectBox, fieldGridClass } from '@/components/ui';
import { Box, LedgerPicker } from '../../ui';
import { PeriodPicker } from './PeriodPicker';

const PARTY_TYPES = [{ value: 'debtors', label: 'Debtors' }, { value: 'creditors', label: 'Creditors' }];
const BILL_TYPES = [{ value: 'invoice', label: 'Invoice' }, { value: 'creditnote', label: 'Credit Note' }];
const REPORT_TYPES = [{ value: 'unbilled', label: 'UNBILLED' }, { value: 'short', label: 'BILLED / SHORT' }];
const VOUCHER_TYPES = [{ value: 'all', label: 'All' }, { value: 'bank', label: 'Bank' }, { value: 'cash', label: 'Cash' }, { value: 'journal', label: 'Journal' }];
const DETAIL_OPTIONS = [{ value: 'summary', label: 'Summary' }, { value: 'detail', label: 'Detailed (bill wise)' }];
const BUCKETS = [1, 2, 3, 4, 5];

// the filters a report asks for (item.filters), one line of the field grid; children = the button cell after them
export function ReportFilters({ item, report, children }) {
  const { filters, params, setParam, look } = report;
  const has = (key) => filters.includes(key);
  const textInput = (key, extra) => <Input data-allow-text value={params[key]} onChange={(event) => setParam(key)(event.target.value)} {...extra} />;
  return (
    <Box title={item.label} right={<span className="tw:text-[10.5px] tw:font-semibold tw:text-muted-foreground tw:normal-case">{item.desc}</span>} bodyClassName={fieldGridClass()}>
      {has('from') && <PeriodPicker from={params.from} to={params.to} onChange={report.setPeriod} />}
      {has('asOn') && <Field label="As On"><DateInput value={params.asOn} onValueChange={setParam('asOn')} /></Field>}
      {has('partyType') && (
        <Field label="Account Type">
          <SelectBox options={PARTY_TYPES} value={params.partyType} onValueChange={setParam('partyType')} placeholder="Both" clearable clearLabel="Both" />
        </Field>
      )}
      {has('billType') && (
        <Field label="Type"><SelectBox options={BILL_TYPES} value={params.billType} onValueChange={setParam('billType')} placeholder="All" clearable clearLabel="All" /></Field>
      )}
      {has('search') && (
        <Field label="Search">
          {textInput('search', { onKeyDown: (event) => event.key === 'Enter' && report.run(), placeholder: 'Voucher, invoice no, party, docket, MAWB / HAWB, narration or amount' })}
        </Field>
      )}
      {has('party') && <Field label="Party Name">{textInput('party', { placeholder: 'All parties' })}</Field>}
      {has('jobNo') && <Field label="Docket No">{textInput('jobNo', { placeholder: 'All dockets' })}</Field>}
      {has('cn') && (
        <Field label="Credit notes only"><Checkbox checked={!!params.cn} onCheckedChange={(value) => setParam('cn')(value === true)} /></Field>
      )}
      {has('rtype') && <Field label="Report Type"><SelectBox options={REPORT_TYPES} value={params.rtype} onValueChange={setParam('rtype')} /></Field>}
      {has('vtype') && <Field label="Type"><SelectBox options={VOUCHER_TYPES} value={params.vtype} onValueChange={setParam('vtype')} /></Field>}
      {has('buckets') && BUCKETS.map((bucket) => (
        <Field key={bucket} label={'Interval R' + bucket + ' (days)'}>
          <NumberInput decimals={0} align="right" title={'R' + bucket} value={String(params['r' + bucket] ?? '')} onValueChange={setParam('r' + bucket)} />
        </Field>
      ))}
      {has('buckets') && (
        <Field label="Report">
          <SelectBox options={DETAIL_OPTIONS} value={params.detail ? 'detail' : 'summary'} onValueChange={(value) => setParam('detail')(value === 'detail')} />
        </Field>
      )}
      {has('group') && (
        <Field label="Group">
          <SelectBox options={look.groups.map((group) => ({ value: group.id, label: group.name }))} value={params.groupId} onValueChange={setParam('groupId')}
            placeholder="All groups" clearable clearLabel="All groups" />
        </Field>
      )}
      {has('fy') && (
        <Field label="Financial Year">
          <SelectBox options={look.years.map((year) => ({ value: year.id, label: year.name || year.code }))} value={params.fyId} onValueChange={setParam('fyId')}
            placeholder="Current" clearable clearLabel="Current" />
        </Field>
      )}
      {has('ledger') && (
        <Field label="Account Name" required>
          <LedgerPicker id="repl" list={look.ledgers} value={params.ledgerId} onChange={setParam('ledgerId')} mandatory />
        </Field>
      )}
      {children}
    </Box>
  );
}
