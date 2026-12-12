// One bill of lading of a CSN in a window: a master BL or a house BL. The tabs follow the objects of the CSN file -
// the BL and its cargo, the parties, the goods, the containers, the itinerary and an earlier declaration. Which of
// them a cargo needs is decided by the guide of customs; "Validate" on the CSN tells what is still missing.
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, DataTable, DateInput, Field, Input, Modal, SelectBox, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui';
import {
  CARGO_MOVEMENT_OPTIONS, CARGO_NATURE_OPTIONS, CARGO_TYPE_OPTIONS, CIN_TYPE_OPTIONS, EQUIPMENT_TYPE_OPTIONS,
  ITEM_TYPE_OPTIONS, LOAD_STATUS_OPTIONS, MASTER_CONSOLIDATED_OPTIONS, PARTY_CODE_TYPE_OPTIONS, PREVIOUS_DECLARATION_OPTIONS,
  SEAL_TYPE_OPTIONS, TRANSPORT_MODE_OPTIONS, VOLUME_UNIT_OPTIONS, WEIGHT_UNIT_OPTIONS, YES_NO_OPTIONS,
} from './csnConfig';

// how a box cleans what is typed into it
const CLEAN = {
  code: (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
  upper: (value) => value.toUpperCase(),
  digits: (value) => value.replace(/\D/g, ''),
  decimal: (value) => value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'),
  letters: (value) => value.toUpperCase().replace(/[^A-Z]/g, ''),
};

const valueAt = (source, path) => path.split('.').reduce((node, key) => (node === null || node === undefined ? undefined : node[key]), source);
// a copy of source with the value at path changed; the objects on the way are copied, the rest is shared
function withValueAt(source, path, value) {
  const keys = path.split('.');
  const copy = { ...source };
  let node = copy;
  for (const key of keys.slice(0, -1)) {
    node[key] = { ...(node[key] || {}) };
    node = node[key];
  }
  node[keys[keys.length - 1]] = value;
  return copy;
}

// one box: { path, label, kind: text | select | date, clean, options, maxLength, span, placeholder }.
// id comes from the Field around it, so that the label belongs to the box
function Box({ spec, value, onChange, disabled, id, 'aria-label': ariaLabel }) {
  if (spec.kind === 'select') return <SelectBox id={id} value={value ?? ''} disabled={disabled} options={spec.options} clearable={spec.clearable} onValueChange={onChange} />;
  if (spec.kind === 'date') return <DateInput id={id} value={value ?? ''} disabled={disabled} onValueChange={onChange} />;
  const clean = CLEAN[spec.clean];
  return (
    <Input
      id={id}
      aria-label={ariaLabel}
      value={value ?? ''}
      disabled={disabled}
      maxLength={spec.maxLength}
      placeholder={spec.placeholder}
      inputMode={spec.clean === 'digits' ? 'numeric' : spec.clean === 'decimal' ? 'decimal' : undefined}
      onChange={(event) => onChange(clean ? clean(event.target.value) : event.target.value)}
    />
  );
}

const SPAN = { 2: 'tw:col-span-2', 4: 'tw:col-span-2 tw:md:col-span-4' };

function Boxes({ specs, bl, setAt, isLocked }) {
  return (
    <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-4">
      {specs.map((spec) => (
        <Field key={spec.path} label={spec.label} layout="col" className={SPAN[spec.span]}>
          <Box spec={spec} value={valueAt(bl, spec.path)} disabled={isLocked(spec)} onChange={(value) => setAt(spec.path, value)} />
        </Field>
      ))}
    </div>
  );
}

// a small table of rows edited in place: goods items, containers, legs of the itinerary
function RowsGrid({ rows, columns, blankRow, addLabel, emptyText, disabled, onChange }) {
  const setCell = (index, key, value) => onChange(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)));
  const tableColumns = [
    { key: 'serial', header: '#', width: 30, align: 'center', cell: (row, index) => index + 1 },
    ...columns.map((column) => ({
      key: column.path,
      header: column.label,
      width: column.width,
      cell: (row, index) => <Box spec={column} aria-label={column.label} value={row[column.path]} disabled={disabled} onChange={(value) => setCell(index, column.path, value)} />,
    })),
    {
      key: 'remove',
      header: '',
      width: 34,
      align: 'center',
      cell: (row, index) => !disabled && (
        <Button variant="ghost" size="icon-sm" className="tw:text-destructive" aria-label="Remove this line" title="Remove this line" onClick={() => onChange(rows.filter((kept, rowIndex) => rowIndex !== index))}><Trash2 /></Button>
      ),
    },
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5">
      <DataTable columns={tableColumns} rows={rows.map((row, index) => ({ ...row, rowKey: index }))} rowKey="rowKey" stickyHeader={false} mobileCards={false} emptyText={emptyText} containerClassName="tw:rounded-md tw:border tw:border-border" />
      {!disabled && <div><Button onClick={() => onChange([...rows, { ...blankRow }])}><Plus /> {addLabel}</Button></div>}
    </div>
  );
}

const partySpecs = (key) => [
  { path: `details.doc.${key}.name`, label: 'Name', maxLength: 70, span: 2 },
  { path: `details.doc.${key}.code`, label: key === 'notify' ? 'PAN' : 'Code (IEC / PAN / GSTIN)', clean: 'code', maxLength: 17 },
  { path: `details.doc.${key}.codeType`, label: 'Code type', kind: 'select', options: PARTY_CODE_TYPE_OPTIONS, clearable: true },
  { path: `details.doc.${key}.street`, label: 'Street address', maxLength: 70, span: 2 },
  { path: `details.doc.${key}.city`, label: 'City', maxLength: 70 },
  { path: `details.doc.${key}.country`, label: 'Country code (IN, AE)', clean: 'letters', maxLength: 2 },
  { path: `details.doc.${key}.stateCode`, label: 'State code (India, 07)', clean: 'digits', maxLength: 2 },
  { path: `details.doc.${key}.stateName`, label: 'State / province (abroad)', maxLength: 35 },
  { path: `details.doc.${key}.postCode`, label: 'PIN / post code', maxLength: 9 },
];
const PARTIES = [['consignor', 'Consignor (shipper)'], ['consignee', 'Consignee'], ['notify', 'Notified party - left empty, the consignee is sent']];

const ITEM_COLUMNS = [
  { path: 'hsCd', label: 'HS code', width: 100, clean: 'digits', maxLength: 8 },
  { path: 'desc', label: 'Description', maxLength: 256 },
  { path: 'unoCd', label: 'UN no', width: 76, clean: 'code', maxLength: 5, placeholder: 'ZZZZZ' },
  { path: 'imdgCd', label: 'IMDG', width: 66, maxLength: 3, placeholder: 'ZZZ' },
  { path: 'pkgs', label: 'Pkgs', width: 70, clean: 'digits', maxLength: 8 },
  { path: 'pkgType', label: 'Pkg type', width: 76, clean: 'code', maxLength: 3 },
];
const CONTAINER_COLUMNS = [
  { path: 'no', label: 'Container no', width: 120, clean: 'code', maxLength: 17, placeholder: 'ABCU1234567' },
  { path: 'type', label: 'Type', width: 110, kind: 'select', options: EQUIPMENT_TYPE_OPTIONS },
  // the ISO size-type code of the box: 22G1 a 20 ft, 42G1 a 40 ft, 45G1 a 40 ft high cube
  { path: 'size', label: 'ISO size', width: 76, clean: 'code', maxLength: 4, placeholder: '42G1' },
  { path: 'loadStatus', label: 'Load', width: 70, kind: 'select', options: LOAD_STATUS_OPTIONS },
  { path: 'sealType', label: 'Seal type', width: 80, kind: 'select', options: SEAL_TYPE_OPTIONS, clearable: true },
  { path: 'sealNo', label: 'Seal no', width: 100, clean: 'code', maxLength: 15 },
  { path: 'soc', label: 'SOC', width: 58, kind: 'select', options: YES_NO_OPTIONS },
  { path: 'agentCode', label: 'Agent code', width: 100, clean: 'code', maxLength: 17 },
  { path: 'weight', label: 'Weight kg', width: 84, clean: 'decimal' },
  { path: 'pkgs', label: 'Pkgs', width: 66, clean: 'digits', maxLength: 8 },
];
const ITINERARY_COLUMNS = [
  { path: 'port', label: 'Port of call', width: 100, clean: 'code', maxLength: 10, placeholder: 'AEJEA' },
  { path: 'portName', label: 'or its name', maxLength: 256 },
  { path: 'nextPort', label: 'Next port', width: 100, clean: 'code', maxLength: 10, placeholder: 'INNSA1' },
  { path: 'nextPortName', label: 'or its name', maxLength: 256 },
  { path: 'mode', label: 'By', width: 100, kind: 'select', options: TRANSPORT_MODE_OPTIONS },
];
const BLANK_ITEM = { hsCd: '', desc: '', unoCd: '', imdgCd: '', pkgs: '', pkgType: 'PKG' };
const BLANK_CONTAINER = { no: '', type: 'CN', size: '', loadStatus: 'LCL', sealType: '', sealNo: '', soc: 'N', agentCode: '', weight: '', pkgs: '' };
const BLANK_LEG = { port: '', portName: '', nextPort: '', nextPortName: '', mode: '1' };

const HEADING = 'tw:mt-2 tw:mb-1 tw:text-entry tw:font-bold tw:text-head';

export default function BlEditor({ bl, readOnly, onSave, onClose }) {
  const [draft, setDraft] = useState(bl);
  const [tab, setTab] = useState('cargo');
  const isHouse = draft.level === 'H';
  const isFiled = draft.state === 'FILED';
  const setAt = (path, value) => setDraft((current) => withValueAt(current, path, value));
  const setList = (key) => (rows) => setDraft((current) => ({ ...current, details: { ...current.details, [key]: rows } }));
  // customs knows a filed BL by its number: that box stays as it is
  const isLocked = (spec) => readOnly || (isFiled && spec.path === 'blNo');

  const referenceSpecs = [
    { path: 'blNo', label: isHouse ? 'House BL no' : 'Master BL no', clean: 'code', maxLength: 20 },
    { path: 'blDate', label: 'BL date', kind: 'date' },
    ...(isHouse ? [] : [{ path: 'consolidated', label: 'Consolidated', kind: 'select', options: MASTER_CONSOLIDATED_OPTIONS }]),
    { path: 'prevDec', label: 'Previous declaration', kind: 'select', options: PREVIOUS_DECLARATION_OPTIONS },
    { path: 'details.consolidatorPan', label: 'Consolidator PAN', clean: 'code', maxLength: 10 },
    { path: 'typOfCrgo', label: 'Type of cargo', kind: 'select', options: CARGO_TYPE_OPTIONS },
    { path: 'crgoMvmt', label: 'Cargo movement', kind: 'select', options: CARGO_MOVEMENT_OPTIONS },
    { path: 'details.loc.itemTyp', label: 'Item type', kind: 'select', options: ITEM_TYPE_OPTIONS },
    { path: 'details.loc.natrOfCrgo', label: 'Nature of cargo', kind: 'select', options: CARGO_NATURE_OPTIONS },
  ];
  const placeSpecs = [
    { path: 'details.loc.firstPrtOfEntry', label: 'First port of entry / last of departure', clean: 'code', maxLength: 6, placeholder: 'INNSA1' },
    { path: 'details.loc.destPrt', label: 'Destination (port / ICD / CFS)', clean: 'code', maxLength: 6 },
    { path: 'details.loc.nxtPrtOfUnlading', label: 'Next port of unlading', clean: 'code', maxLength: 6 },
    { path: 'details.doc.prtOfAcptCdd', label: 'Port of acceptance (loading)', clean: 'code', maxLength: 6, placeholder: 'AEJEA' },
    { path: 'details.doc.prtOfAcptName', label: 'or its name', maxLength: 256 },
    { path: 'details.doc.prtOfReceiptCdd', label: 'Port of receipt (discharge)', clean: 'code', maxLength: 10, placeholder: 'INNSA1' },
    { path: 'details.doc.prtOfReceiptName', label: 'or its name', maxLength: 256 },
  ];
  const measureSpecs = [
    { path: 'packages', label: 'Packages', clean: 'digits', maxLength: 8 },
    { path: 'details.msr.typsOfPkgs', label: 'Type of packages', clean: 'code', maxLength: 3 },
    { path: 'grossWeight', label: 'Gross weight', clean: 'decimal' },
    { path: 'details.msr.unitOfWeight', label: 'Unit of weight', kind: 'select', options: WEIGHT_UNIT_OPTIONS },
    { path: 'details.msr.netWeight', label: 'Net weight', clean: 'decimal' },
    { path: 'details.msr.grossVolume', label: 'Gross volume (liquid bulk)', clean: 'decimal' },
    { path: 'details.msr.unitOfVolume', label: 'Unit of volume', kind: 'select', options: VOLUME_UNIT_OPTIONS, clearable: true },
    { path: 'details.msr.invoiceValue', label: 'Invoice value', clean: 'decimal' },
    { path: 'details.msr.currency', label: 'Currency', clean: 'letters', maxLength: 3 },
    { path: 'details.msr.marks', label: 'Marks and numbers', maxLength: 512, span: 2 },
    { path: 'details.doc.goodsDesc', label: 'Goods description as per the BL', maxLength: 512, span: 4 },
  ];
  const carrierSpecs = [
    { path: 'details.trnshpr.trnshprCd', label: 'Transhipper code (PAN of the carrier)', clean: 'code', maxLength: 10 },
    { path: 'details.trnshpr.trnshprBond', label: 'Transhipper bond no', clean: 'code', maxLength: 10 },
  ];
  const previousSpecs = [
    { path: 'details.prev.cinTyp', label: 'CIN type', kind: 'select', options: CIN_TYPE_OPTIONS, clearable: true },
    { path: 'details.prev.mcinPcin', label: 'MCIN / PCIN (of the shipping bill)', clean: 'code', maxLength: 20, span: 2 },
    { path: 'details.prev.csnSiteId', label: 'CSN custom house', clean: 'code', maxLength: 6 },
    { path: 'details.prev.csnNmbr', label: 'CSN no', clean: 'digits', maxLength: 7 },
    { path: 'details.prev.csnDt', label: 'CSN date', kind: 'date' },
    { path: 'details.prev.csnSbmtdTyp', label: 'CSN filed by (type)', clean: 'code', maxLength: 4, placeholder: 'ANC' },
    { path: 'details.prev.csnSbmtdBy', label: 'CSN filed by (code)', clean: 'code', maxLength: 20 },
  ];
  const boxes = (specs) => <Boxes specs={specs} bl={draft} setAt={setAt} isLocked={isLocked} />;
  const count = (key) => (draft.details[key].length ? ` (${draft.details[key].length})` : '');

  return (
    <Modal
      open
      width={1040}
      closeOnOutside={false}
      title={`${isHouse ? 'House BL' : 'Master BL'} ${draft.blNo || '(new)'}`}
      description={isFiled ? 'Customs has this BL: a change here goes into the next amendment' : 'What the CSN file says about this bill of lading'}
      onClose={onClose}
      footer={readOnly ? <Button onClick={onClose}>Close</Button> : (
        <>
          <Button variant="success" onClick={() => onSave(draft)}>Keep</Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      )}
    >
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList variant="pill">
          <TabsTrigger value="cargo">BL and cargo</TabsTrigger>
          <TabsTrigger value="parties">Parties</TabsTrigger>
          <TabsTrigger value="goods">Goods{count('items')}</TabsTrigger>
          <TabsTrigger value="containers">Containers{count('containers')}</TabsTrigger>
          <TabsTrigger value="itinerary">Itinerary{count('itinerary')}</TabsTrigger>
          <TabsTrigger value="previous">Earlier declaration</TabsTrigger>
        </TabsList>
        <TabsContent value="cargo">
          {boxes(referenceSpecs)}
          <div className={HEADING}>Places</div>
          {boxes(placeSpecs)}
          <div className={HEADING}>Packages, weight, description</div>
          {boxes(measureSpecs)}
          <div className={HEADING}>Transhipper (only for cargo moving on under transhipment)</div>
          {boxes(carrierSpecs)}
        </TabsContent>
        <TabsContent value="parties">
          {PARTIES.map(([key, label]) => (
            <div key={key}>
              <div className={HEADING}>{label}</div>
              {boxes(partySpecs(key))}
            </div>
          ))}
        </TabsContent>
        <TabsContent value="goods">
          <RowsGrid rows={draft.details.items} columns={ITEM_COLUMNS} blankRow={BLANK_ITEM} addLabel="Add goods item" disabled={readOnly} onChange={setList('items')}
            emptyText="No goods item. A house BL (and a straight master BL) needs its goods; a consolidated master BL does not." />
        </TabsContent>
        <TabsContent value="containers">
          <RowsGrid rows={draft.details.containers} columns={CONTAINER_COLUMNS} blankRow={BLANK_CONTAINER} addLabel="Add container" disabled={readOnly} onChange={setList('containers')}
            emptyText="No container yet. A container of a house BL must also be among the containers of its master BL." />
        </TabsContent>
        <TabsContent value="itinerary">
          <RowsGrid rows={draft.details.itinerary} columns={ITINERARY_COLUMNS} blankRow={BLANK_LEG} addLabel="Add leg" disabled={readOnly} onChange={setList('itinerary')}
            emptyText="No leg yet. Give the way of the cargo from the place of acceptance to the place of receipt, a line for every change of conveyance." />
        </TabsContent>
        <TabsContent value="previous">
          <p className="tw:mt-0 tw:mb-2 tw:text-[11px] tw:text-muted-foreground">Only when the previous declaration is not None: for an export house BL the PCIN of its shipping bill; for cargo declared in an earlier CSN, that CSN.</p>
          {boxes(previousSpecs)}
        </TabsContent>
      </Tabs>
    </Modal>
  );
}
