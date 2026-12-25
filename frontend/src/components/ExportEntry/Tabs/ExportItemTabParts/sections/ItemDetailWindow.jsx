import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/utils';
import { asList } from '@/utils/asList';
import { Button, ComboInput, DataTable, DateInput, Field, Input, Modal, NumberInput, SelectBox, Textarea } from '@/components/ui';
import { getMaster } from '@/utils/masterCache';
import { getParties } from '@/utils/partiesCache';
import { cessDirectoryMatches, cessDirectoryRows } from '@/utils/exportCessDirectory';
import { STR_DIRECTORY_EMPTY, isF7, partyAddressRows, partyOf } from '@/utils/f7Lookups';
import { IEC_SEARCH_MIN, IEC_SEARCH_TOO_SHORT } from '@/utils/exportSchemeParts';
import { manufacturerFromParty, thirdPartyFromParty } from '@/utils/itemWindowRules';
import LookupWindow, { ADDRESS_COLUMNS } from '../../../LookupWindow';
import IecSearchWindow from '../../Schemes/IecSearchWindow';
import { DETAIL_WINDOWS, detailCount, fieldError, isBlank } from '../itemDetailWindows';

const YES_NO_OPTIONS = [{ value: 'N', label: 'N - No' }, { value: 'Y', label: 'Y - Yes' }];
const MAX_ERRORS_SHOWN = 4;
const SPAN_CLASSES = { 2: 'tw:sm:col-span-2', 4: 'tw:sm:col-span-2 tw:lg:col-span-4' };

const cleaned = (field, value) => {
  if (field.upper) return String(value).toUpperCase();
  if (field.digits) return String(value).replace(/\D/g, '');
  return value;
};

// a list read once when the box is drawn; a list that cannot be read leaves the box a plain one to type in
function useList(read) {
  const [list, setList] = useState([]);
  useEffect(() => {
    let isCurrent = true;
    read().then((rows) => { if (isCurrent && Array.isArray(rows)) setList(rows); }).catch(() => {});
    return () => { isCurrent = false; };
  }, [read]);
  return list;
}

const nameMatches = (party, query) => String(party.name || '').toLowerCase().includes(query.toLowerCase());
const partyOption = (party) => (
  <span className="tw:flex tw:flex-col">
    <b className="tw:text-[11px] tw:text-primary">{party.name}</b>
    <span className="tw:text-[10px] tw:text-muted-foreground">{[party.street, party.city].filter(Boolean).join(', ')}</span>
  </span>
);

// what a party picked in the name box fills, by the window the box is in
const FROM_PARTY = { manufacturer: manufacturerFromParty, thirdParty: thirdPartyFromParty };

// The name of the maker / the other exporter: typed, or picked from the Party Master - then its details come with it
function PartyNameBox({ field, value, onChange, onFill }) {
  const parties = useList(getParties);
  return (
    <ComboInput data-allow-text="" upper={field.upper} maxLength={field.max} placeholder={field.placeholder} options={parties} getValue={(party) => party.name}
      filter={nameMatches} renderOption={partyOption} value={value ?? ''} onValueChange={(name) => onChange(cleaned(field, name))}
      onSelect={(party) => onFill(FROM_PARTY[field.party](party))} />
  );
}

const readCountries = () => getMaster('/masters/countries');

const countryMatches = (country, query) => {
  const typed = query.toLowerCase();
  return country.value.toLowerCase().startsWith(typed) || String(country.label || '').toLowerCase().includes(typed);
};

// A country box keeps the two-letter code. The name can be typed to find it in the list; picking it puts the code
function CountryBox({ field, value, onChange, invalid }) {
  const countries = useList(readCountries);
  const options = useMemo(() => countries.filter((country) => /^[A-Za-z]{2}$/.test(String(country.code || ''))).map((country) => ({ value: String(country.code).toUpperCase(), label: country.name })), [countries]);
  return (
    <ComboInput upper aria-invalid={invalid} placeholder={field.placeholder} listClassName="tw:min-w-56" options={options} filter={countryMatches}
      title="The two-letter country code - type the name to find it" value={value ?? ''} onValueChange={(code) => onChange(String(code).toUpperCase())} />
  );
}

function DetailControl({ field, value, onChange, onFill, onHelp }) {
  const invalid = !!fieldError(field, value) && (field.required || !isBlank(value));
  // F7 on a box with a help list (iCAFFE's help key)
  const openHelp = field.help && onHelp ? (event) => {
    if (!isF7(event)) return;
    event.preventDefault();
    onHelp(field.help);
  } : undefined;
  if (field.party && onFill) return <PartyNameBox field={field} value={value} onChange={onChange} onFill={onFill} />;
  if (field.country) return <CountryBox field={field} value={value} onChange={onChange} invalid={invalid} />;
  if (field.yesNo) return <SelectBox options={YES_NO_OPTIONS} value={value || 'N'} onValueChange={onChange} />;
  if (field.options) {
    return <SelectBox clearable clearLabel="Select" placeholder="Select" options={field.options.map(([code, label]) => ({ value: code, label }))} value={value || ''} onValueChange={onChange} />;
  }
  if (field.date) return <DateInput value={value || ''} onValueChange={onChange} />;
  if (field.area) {
    return <Textarea aria-invalid={invalid} className="tw:h-16" maxLength={field.max} value={value || ''} onChange={(event) => onChange(cleaned(field, event.target.value))} />;
  }
  if (field.number || field.digits) {
    return (
      <NumberInput aria-invalid={invalid} align={field.number ? 'right' : 'left'} decimals={field.digits ? 0 : undefined} maxLength={field.max}
        placeholder={field.placeholder} title={field.title} value={value ?? ''} onValueChange={onChange} onKeyDown={openHelp} />
    );
  }
  return (
    <Input aria-invalid={invalid} data-allow-text="" maxLength={field.max} placeholder={field.placeholder} title={field.title} onKeyDown={openHelp}
      value={value ?? ''} onChange={(event) => onChange(cleaned(field, event.target.value))} />
  );
}

const newRowId = () => String(Date.now() + Math.random());
// iCAFFE's list behind F7 on Cess Serial No
const CESS_COLUMNS = [
  { key: 'serialNo', header: 'CESS SR NO', width: 150, className: 'tw:font-semibold' },
  { key: 'ritc', header: 'RITC', width: 120 },
  { key: 'rate', header: 'CESS RATE', width: 110, align: 'right' },
];
// what a branch picked with F7 on Branch Sr No fills in the Third Party window (the IEC and the name stay)
const BRANCH_BOXES = ['tpExpBranch', 'tpExpAddress1', 'tpExpAddress2', 'tpExpCity', 'tpExpPin', 'tpExpGstnType', 'tpExpGstnId'];

/** The details window of a Y/N switch of the item (see DETAIL_WINDOWS). Cancel keeps nothing; a switch turned Y with no details goes back to N. */
export default function ItemDetailWindow({ which, onClose, formData, setFormData }) {
  const detail = DETAIL_WINDOWS[which];
  const [values, setValues] = useState(() => Object.fromEntries(detail.fields.map((field) => [field.key, formData[field.key] ?? (field.yesNo ? 'N' : '')])));
  const [rows, setRows] = useState(() => asList(formData[detail.rowsKey]).map((row, index) => ({ ...row, _id: row._id || `${Date.now()}-${index}` })));

  const cancel = () => {
    if (!detailCount(which, formData)) setFormData((previous) => ({ ...previous, [detail.flag]: 'N' }));
    onClose();
  };

  // F7 in the Third Party window. On IEC: iCAFFE's search of the exporters - the one picked brings its name, branch
  // and address, as a party picked in the name box does. On Branch Sr No: the addresses of that IEC - the one picked
  // gives the branch number with its address and GSTIN.
  const [help, setHelp] = useState(null); // { kind: 'iec', startText } | { kind: 'branch' }
  const [partyList, setPartyList] = useState(null); // null until the Party Master is read
  const readParties = () => getParties().then((list) => { const parties = Array.isArray(list) ? list : []; setPartyList(parties); return parties; }).catch(() => { setPartyList([]); return []; });
  const fill = (filled) => setValues((previous) => ({ ...previous, ...filled }));
  const openHelp = (kind) => {
    if (kind === 'iec') {
      const startText = String(values.tpExpIec || '').trim().toUpperCase();
      if (startText.length < IEC_SEARCH_MIN) { toast.error(IEC_SEARCH_TOO_SHORT); return; }
      setHelp({ kind, startText });
    } else {
      setHelp({ kind });
    }
    readParties();
  };
  const pickIec = async (line) => {
    setHelp(null);
    const party = partyOf(partyList || await readParties(), { iec: line.iecCode });
    const branch = party && (party.branches || []).find((row) => String(row.branchSrNo) === String(line.branchSrNo));
    fill(party ? thirdPartyFromParty(party, branch) : { tpExpIec: line.iecCode });
  };
  const branchParty = help?.kind === 'branch' ? partyOf(partyList, { iec: values.tpExpIec, name: values.tpExpName }) : null;
  const pickBranch = (row) => {
    const picked = thirdPartyFromParty(branchParty, row.branch);
    fill(Object.fromEntries(BRANCH_BOXES.map((key) => [key, picked[key]])));
    setHelp(null);
  };
  const confirm = () => {
    if (detail.kind === 'grid') {
      const filledRows = rows.filter((row) => detail.fields.some((field) => !isBlank(row[field.key])));
      const errors = filledRows.flatMap((row, index) => detail.fields.map((field) => fieldError(field, row[field.key])).filter(Boolean).map((error) => `Row ${index + 1}: ${error}`));
      if (errors.length) {
        toast.error(errors.slice(0, MAX_ERRORS_SHOWN).join('\n'), { duration: 5000 });
        return;
      }
      setFormData((previous) => ({ ...previous, [detail.rowsKey]: filledRows.map(({ _id, ...row }) => row), [detail.flag]: filledRows.length ? 'Y' : 'N' }));
    } else {
      const errors = detail.fields.map((field) => fieldError(field, values[field.key])).filter(Boolean);
      const anythingFilled = detail.fields.some((field) => !field.yesNo && !isBlank(values[field.key]));
      if (anythingFilled && errors.length) {
        toast.error(errors.slice(0, MAX_ERRORS_SHOWN).join('\n'), { duration: 5000 });
        return;
      }
      setFormData((previous) => ({ ...previous, ...values, [detail.flag]: anythingFilled ? 'Y' : 'N' }));
    }
    onClose();
  };

  const setRowValue = (rowId, key, value) => setRows((previous) => previous.map((row) => (row._id === rowId ? { ...row, [key]: value } : row)));

  // F7 in a row of a list window. Cess Serial No: iCAFFE's cess directory, opened on what is typed in the box, else
  // on the RITC of the item - the line picked gives the serial number and its rate. STR item code: the STR directory
  // has no entry (iCAFFE's list is empty too), so the code is typed.
  const [rowHelp, setRowHelp] = useState(null); // { rowId, startText }
  const openRowHelp = (kind, row) => {
    if (kind === 'str') { toast(STR_DIRECTORY_EMPTY, { icon: 'ℹ️', duration: 6000 }); return; }
    if (kind === 'cess') setRowHelp({ rowId: row._id, startText: String(row.cessActCode || '').trim() || String(formData.ritc || '').replace(/\D/g, '') });
  };
  const pickCess = (line) => {
    setRows((previous) => previous.map((row) => (row._id === rowHelp.rowId ? { ...row, cessActCode: line.serialNo, cessRate: line.rate } : row)));
    setRowHelp(null);
  };
  const addRow = () => setRows((previous) => [...previous, { _id: newRowId(), ...Object.fromEntries(detail.fields.filter((field) => field.yesNo).map((field) => [field.key, 'N'])) }]);
  const columns = [
    { key: 'serial', header: detail.serialHeader || '#', width: detail.serialHeader ? 70 : 34, cell: (row, index) => index + 1 },
    ...detail.fields.map((field) => ({
      key: field.key, header: field.label, width: field.width,
      cell: (row) => <DetailControl field={field} value={row[field.key]} onChange={(value) => setRowValue(row._id, field.key, value)} onHelp={(kind) => openRowHelp(kind, row)} />,
    })),
    {
      key: 'remove', header: '', width: 40,
      cell: (row) => (
        <Button variant="ghost" size="icon-sm" className="tw:text-destructive" title="Remove row" aria-label="Remove row"
          onClick={() => setRows((previous) => previous.filter((other) => other._id !== row._id))}>
          <Trash2 />
        </Button>
      ),
    },
  ];

  return (
    <Modal
      open
      title={detail.title}
      description={`Item ${formData.invSr || 1}/${formData.itemSr || 1} · ${formData.desc || 'no description'} · ${detail.hint}`}
      width={detail.kind === 'grid' ? 980 : 820}
      closeOnOutside={false}
      onClose={cancel}
      footer={(
        <>
          <span className="tw:mr-auto tw:text-[11px] tw:text-muted-foreground">* needed by ICEGATE. OK with nothing filled sets the switch back to N.</span>
          <Button onClick={cancel}>Cancel</Button>
          <Button variant="success" onClick={confirm}>OK</Button>
        </>
      )}
    >
      {detail.kind === 'form' ? (
        <div className="tw:grid tw:grid-cols-1 tw:gap-x-3 tw:gap-y-2.5 tw:rounded-md tw:border tw:border-border tw:p-3 tw:sm:grid-cols-2 tw:lg:grid-cols-4">
          {detail.fields.map((field) => (
            <Field key={field.key} label={<span title={field.label}>{field.label}</span>} layout="col" className={cn(SPAN_CLASSES[field.span])}>
              <DetailControl field={field} value={values[field.key]} onChange={(value) => setValues((previous) => ({ ...previous, [field.key]: value }))}
                onFill={fill} onHelp={openHelp} />
            </Field>
          ))}
        </div>
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey="_id" emptyText="No row yet - click Add row." containerClassName="tw:rounded-md tw:border tw:border-border" />
          <div>
            <Button variant="default" disabled={rows.length >= detail.maxRows} onClick={addRow}><Plus /> Add row</Button>
          </div>
        </>
      )}
      <LookupWindow open={Boolean(rowHelp)} title="Cess Directory" width={560} columns={CESS_COLUMNS} rows={cessDirectoryRows()} onPick={pickCess} onClose={() => setRowHelp(null)}
        findLabel="Find By : RITC / Sr No" startText={rowHelp?.startText} matches={cessDirectoryMatches} emptyText="The cess directory has no line for this - type another RITC or serial number." />
      <IecSearchWindow open={help?.kind === 'iec'} startText={help?.startText} onPick={pickIec} onClose={() => setHelp(null)} />
      <LookupWindow open={help?.kind === 'branch'} title="Exporter Address" columns={ADDRESS_COLUMNS} rows={partyList === null ? null : partyAddressRows(branchParty)} onPick={pickBranch}
        onClose={() => setHelp(null)} readingText="Reading the Party Master..."
        emptyText={branchParty ? 'This exporter has no address in the Party Master.' : 'Give the IEC (or the name) of the exporter first - it must be in the Party Master.'} />
    </Modal>
  );
}
