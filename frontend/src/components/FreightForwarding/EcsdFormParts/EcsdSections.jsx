import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, DataTable, DateInput, Field, FieldGrid, Input, SelectBox, Textarea, gridSpan } from '@/components/ui';
import { ChoiceGroup } from '../AirExportParts/widgets';
import { awbNumberOf } from './useEcsd';

const AWB_TYPES = ['AIR WAYBILL', 'HOUSE WAYBILL', 'MASTER AIR WAYBILL'];
const SECURITY_STATUSES = ['SELECT', 'SPX', 'SCO', 'SHR', 'NSC'];
const SECURITY_METHODS = [
  { value: 'SCREENING', label: 'Screening Method' },
  { value: 'EXEMPTION', label: 'Grounds for exemptions' },
  { value: 'RECEIVED', label: 'Received From' },
];
const SCREENING_METHODS = ['PHS', 'VCK', 'XRY', 'EDS', 'AOM', 'EDD', 'ETD', 'CMD'];
const ISSUING_PARTY_FIELDS = ['Country Code', 'Regulated Identifier Type', 'Identifier Code', 'Expiry Date'];

export function EcsdPanel({ title, aside, className, children }) {
  return (
    <div className={cn('tw:flex tw:min-w-0 tw:flex-col tw:gap-1.5 tw:overflow-hidden tw:rounded tw:border tw:border-muted-foreground tw:bg-card', className)}>
      {title && (
        <div className="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:border-b tw:border-l-[6px] tw:border-b-muted-foreground tw:border-l-primary tw:bg-primary/10 tw:px-3 tw:py-1.5 tw:text-[13px] tw:font-extrabold tw:text-head tw:uppercase">
          <span>{title}</span>
          {aside}
        </div>
      )}
      <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-1.5 tw:px-1.5 tw:pb-1.5">{children}</div>
    </div>
  );
}

export function AwbPicker({ ecsd }) {
  const { declaration, setField, awbs, loadAwbs, pickedAwb, setPickedAwb, addAwb } = ecsd;
  const firstAwbByNumber = new Map();
  awbs.forEach((awb) => {
    const number = awbNumberOf(awb);
    if (number && !firstAwbByNumber.has(number)) firstAwbByNumber.set(number, awb);
  });
  const awbOptions = [...firstAwbByNumber].map(([number, awb]) => ({ value: number, label: `${number}${awb.destination ? ` - ${awb.destination}` : ''}` }));

  return (
    <FieldGrid>
      <Field label="From Date"><DateInput value={declaration.fromDate} onValueChange={setField('fromDate')} /></Field>
      <Field label="To Date"><DateInput value={declaration.toDate} onValueChange={setField('toDate')} /></Field>
      <Field label="Air Waybill Type">
        <SelectBox className="tw:flex-1" value={declaration.docType} onValueChange={setField('docType')} options={AWB_TYPES} />
        <Button variant="default" size="icon-sm" title="Reload the AWB list" onClick={loadAwbs}><Search /></Button>
      </Field>
      <Field label="Air Waybill Number">
        <SelectBox className="tw:flex-1" value={pickedAwb} onValueChange={setPickedAwb} placeholder={awbs.length ? 'SELECT' : 'No AWB found'} options={awbOptions} />
        <Button variant="default" size="sm" onClick={addAwb}>Add</Button>
      </Field>
    </FieldGrid>
  );
}

export function ConsignmentPanels({ ecsd }) {
  const { consignment, setNature, declaration, setField } = ecsd;
  return (
    <>
      <EcsdPanel title="Regulated Entity Category and Identifier - Security Status Issuing Party">
        <FieldGrid>
          {ISSUING_PARTY_FIELDS.map((label) => (
            <Field key={label} label={label}><Input disabled /></Field>
          ))}
        </FieldGrid>
      </EcsdPanel>
      <EcsdPanel title="Unique Consignment Identifier - Air waybill Number">
        <FieldGrid>
          <Field label="AWB Prefix"><Input disabled value={consignment.awbPrefix || ''} /></Field>
          <Field label="AWB Serial Number"><Input disabled value={consignment.awbSuffix || ''} /></Field>
        </FieldGrid>
      </EcsdPanel>

      <EcsdPanel title="Contents of the consignment">
        <FieldGrid>
          <Field label="Contents" span={4}>
            <Textarea data-allow-text className="tw:h-10 tw:resize-none" value={consignment.nature || ''} onChange={(event) => setNature(event.target.value)} />
          </Field>
          <Field label="Consolidation">
            <Checkbox checked={declaration.consolidation} onCheckedChange={(checked) => setField('consolidation')(checked === true)} />
          </Field>
        </FieldGrid>
      </EcsdPanel>
    </>
  );
}

const HAWB_COLUMNS = [
  { key: 'awbNumber', header: 'HAWB No.', className: 'tw:font-bold tw:text-head' },
  { key: 'shipperName', header: 'Shipper' },
  { key: 'consigneeName', header: 'Consignee' },
  { key: 'origin', header: 'Origin', align: 'center' },
  { key: 'destination', header: 'Dest', align: 'center' },
  { key: 'totalPieces', header: 'Pkgs', align: 'center' },
  { key: 'grossWeight', header: 'Gross Wt.', align: 'center', cell: (hawb) => (hawb.grossWeight ? Number(hawb.grossWeight).toFixed(2) : '') },
  {
    key: 'goods',
    header: 'Goods Desc',
    className: 'tw:max-w-[180px] tw:truncate',
    cell: (hawb) => {
      const goods = hawb.formData?.natureOfGoods || hawb.handlingInformation;
      return <span title={goods || ''}>{goods || '—'}</span>;
    },
  },
];

export function LinkedHawbsPanel({ linkedHawbs, loading }) {
  const status = (
    <span className={cn('tw:text-[11px] tw:font-normal tw:normal-case', loading ? 'tw:text-muted-foreground' : 'tw:text-success')}>
      {loading ? 'Loading...' : `${linkedHawbs.length} HAWB(s) linked`}
    </span>
  );
  return (
    <EcsdPanel title="Linked House AWBs" aside={status}>
      {linkedHawbs.length === 0 && !loading
        ? <div className="tw:p-3 tw:text-center tw:text-[11px] tw:text-muted-foreground">No linked House AWBs found for this MAWB</div>
        : <DataTable columns={HAWB_COLUMNS} rows={linkedHawbs} rowKey={(hawb, index) => index} />}
    </EcsdPanel>
  );
}

export function RoutePanel({ consignment }) {
  return (
    <FieldGrid className="tw:rounded tw:border tw:border-border tw:p-1.5">
      <Field label="Origin"><Input disabled value={consignment.dep || ''} /></Field>
      <Field label="Destination"><Input disabled value={consignment.dest || ''} /></Field>
      <Field label="Transfer/Transit points"><Input disabled /></Field>
    </FieldGrid>
  );
}

export function SecurityPanels({ declaration, setField }) {
  const toggleMethod = (method) => setField('screeningMethods')(
    declaration.screeningMethods.includes(method)
      ? declaration.screeningMethods.filter((picked) => picked !== method)
      : [...declaration.screeningMethods, method],
  );

  return (
    <>
      <EcsdPanel>
        <FieldGrid className="tw:pt-1.5">
          <Field label="Security Status" required>
            <SelectBox className="tw:w-full" value={declaration.securityStatus} onValueChange={setField('securityStatus')} options={SECURITY_STATUSES} />
          </Field>
          <Field label="Other Screening Method(s)" span={2}>
            <Textarea data-allow-text className="tw:h-10 tw:resize-none tw:bg-secondary" value={declaration.otherScreeningMethods} onChange={(event) => setField('otherScreeningMethods')(event.target.value)} />
          </Field>
          <div className={cn(gridSpan(5), 'tw:pt-2')}>
            <ChoiceGroup value={declaration.securityMethod} onValueChange={setField('securityMethod')} options={SECURITY_METHODS} />
          </div>
          {SCREENING_METHODS.map((method) => (
            <Field key={method} label={method}>
              <Checkbox checked={declaration.screeningMethods.includes(method)} onCheckedChange={() => toggleMethod(method)} />
            </Field>
          ))}
        </FieldGrid>
      </EcsdPanel>

      <EcsdPanel title="Security Status Issued By / Issued On">
        <FieldGrid>
          <Field label="Issuer name or Employee ID" required>
            <Input data-allow-text value={declaration.issuerName} onChange={(event) => setField('issuerName')(event.target.value)} />
          </Field>
          <Field label="Issued Date & Time" required>
            <Input data-allow-text value={declaration.issuedOn} onChange={(event) => setField('issuedOn')(event.target.value)} />
          </Field>
        </FieldGrid>
      </EcsdPanel>

      <EcsdPanel title="Additional Security Information">
        <FieldGrid>
          <Field label="Additional information" span={5}>
            <Textarea data-allow-text className="tw:h-10 tw:resize-none" value={declaration.additionalInfo} onChange={(event) => setField('additionalInfo')(event.target.value)} />
          </Field>
        </FieldGrid>
      </EcsdPanel>
    </>
  );
}
