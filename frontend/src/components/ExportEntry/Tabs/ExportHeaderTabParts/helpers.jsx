import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/utils';
import { ComboInput, Field, Input } from '@/components/ui';
import { gstnFieldsOf, partyClass, partyMerc } from './hooks/partyCodes';
import { SB_HEADER_LIMITS, sbLimit } from '../../sbTextLimits';
import MustFill from '../../MustFill';
import { withFollowers } from './followFields';
import { modeOfPort } from '@/utils/portMode';
import { adCodeChangeMessage, adCodeForExporter, addressInTwoLines, addressLostMessage, branchAddressText, repeatedBranchMessage } from '@/utils/partyBranch';
import { countryByCode } from '@/utils/nameAndCode';
import { includesText, PORT_LIST } from './headerLists';

// one letter matches thousands of ports / party branches: only the best matches are drawn
const MAX_ROWS = 60;

export function WarningText({ children }) {
  return <span className="tw:text-[10px] tw:font-bold tw:text-destructive">⚠ {children}</span>;
}

// a box whose name has a length in the Shipping Bill file takes no more characters than that
export function TextField({ label, name, exportData, onChange, required, labelWidth, className, ...inputProps }) {
  return (
    <Field label={label} required={required} labelWidth={labelWidth} className={className}>
      <Input name={name} required={required} {...sbLimit(SB_HEADER_LIMITS[name], exportData[name] || '')} value={exportData[name] || ''} onChange={onChange} {...inputProps} />
    </Field>
  );
}

// a name box with a type-ahead list and the code box beside it
export function NameCodeField({ label, labelWidth, required, className, code, ...combo }) {
  // the name box has no red border of its own; while a must-fill pair is empty, both its boxes are marked
  return (
    <MustFill on={Boolean(required)}>
      <Field label={label} labelWidth={labelWidth} required={required} className={cn('tw:flex-1', className)}>
        <ComboInput {...combo} />
        {code}
      </Field>
    </MustFill>
  );
}

// port code boxes can be typed (5 / 6 letters, e.g. AEDXB) when the port is not in the list
export function PortCodeInput({ name, exportData, setExportData }) {
  const code = exportData[name] || '';
  return (
    <Input
      required
      maxLength={6}
      title="Port code (can be typed)"
      aria-invalid={Boolean(code) && code.length !== 5 && code.length !== 6}
      className="tw:w-[60px] tw:flex-none"
      value={code}
      onChange={(event) => { const typed = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); setExportData((prev) => withFollowers(prev, { [name]: typed })); }}
    />
  );
}

const portRank = (port, query) => {
  const code = port.portCode?.toLowerCase() || '';
  const name = port.portName?.toLowerCase() || '';
  if (code === query) return 0;
  if (code.startsWith(query)) return 1;
  if (name.startsWith(query)) return 2;
  return code.includes(query) ? 3 : 4;
};

const bestPortMatches = (ports, typed) => {
  const query = typed.toLowerCase();
  return ports
    .filter((port) => port.portCode?.toLowerCase().includes(query) || port.portName?.toLowerCase().includes(query))
    .sort((a, b) => portRank(a, query) - portRank(b, query))
    .slice(0, MAX_ROWS);
};

// Location (customs port): typed text only searches, the port is taken when picked. The loading port takes the same
// port, unless another one was already chosen there.
export function CustomsPortSelect({ ports, exportData, setExportData, id, className }) {
  const [query, setQuery] = useState('');
  const matches = useMemo(() => (query ? bestPortMatches(ports, query) : []), [ports, query]);
  // the location decides the shipment mode (INDEL4 -> AIR, INNSA1 / ICD -> SEA, a land station -> LAND)
  const selectPort = (port) => setExportData((prev) => {
    const mode = modeOfPort(port.portCode, port.rawCategory) || prev.shipmentMode || 'AIR';
    const cargo = mode === 'AIR' && !prev.natureOfCargo ? { natureOfCargo: 'P' } : {};
    return withFollowers(prev, { customsPortCode: port.portCode, customsPortName: port.portName, shipmentMode: mode, ...cargo });
  });

  return (
    <ComboInput id={id} required placeholder="PORT CODE" className={className} listClassName="tw:min-w-72"
      options={matches} filter={() => true} limit={MAX_ROWS} {...PORT_LIST}
      value={exportData.customsPortCode || ''} onValueChange={setQuery} onFocus={() => setQuery('')} onSelect={selectPort} />
  );
}
CustomsPortSelect.floatsLabel = true;

const PARTY_ROLES = {
  SHIPPER: { isRole: (party) => party.isShipper, nameKey: 'shipperName', idKey: 'shipperId', required: true },
  SUBAGENT: { isRole: (party) => party.isSubAgent, nameKey: 'subAgentName', idKey: 'subAgentId', required: false },
  CONSIGNEE: { isRole: (party) => party.isConsignee, nameKey: 'consigneeName', idKey: 'consigneeId', required: true },
};

// one option per party branch (a party without branches is one option with its own address)
export const partyOptions = (parties, type) => parties.filter(PARTY_ROLES[type].isRole).flatMap((party) => {
  const common = { partyId: party.id, partyName: party.name, taxId: party.taxId, panNumber: party.panNumber, mercManuf: party.mercManuf, country: party.countryCode };
  if (!party.branches?.length) {
    return [{ ...common, branchSrNo: '', address1: party.street, address2: '', city: party.city, state: party.stateProvince, pinCode: party.zipPostcode, gstin: '' }];
  }
  return party.branches.map((branch) => ({
    ...common, branchSrNo: branch.branchSrNo, address1: branch.address1, address2: branch.address2, city: branch.city, state: branch.state,
    pinCode: branch.pinCode, gstin: branch.gstin || branch.regNo || '', ctxType: branch.ctxType || '', districtCode: branch.districtCode || '',
  }));
});

function shipperFields(option, party, previous) {
  const gstn = gstnFieldsOf(option, option);
  const drawbackAccount = party?.drawbackAccounts?.[0];
  const address = addressInTwoLines(option.address1, option.address2);
  // The AD code belongs to the exporter: the code of the exporter chosen before is not carried on to this one
  // (it stayed on the job whenever the new exporter had no code, or several, in the Party Master).
  const adCode = adCodeForExporter(party?.adCodes, previous.adCode);
  return {
    shipperId: option.partyId,
    shipperName: option.partyName,
    shipperIec: option.taxId || '',
    ...gstn,
    mercManuf: partyMerc(option.mercManuf) || 'M',
    shipperClass: partyClass(party?.classType) || previous.shipperClass || 'P',
    shipperBranchSrNo: option.branchSrNo,
    shipperAddress1: address.address1,
    shipperAddress2: address.address2,
    shipperCity: option.city || '',
    shipperState: option.state || '',
    shipperPin: option.pinCode || '',
    // the district of origin set on this branch in the Party Master: the items start with it
    shipperDistrictCode: option.districtCode || '',
    adCode,
    panNo: option.panNumber || '',
    autoField_12: option.panNumber || previous.autoField_12 || '',
    drawbackAcNo: drawbackAccount?.accountNo || '',
    ifscCd: drawbackAccount?.ifscCode || '',
    forexCode: drawbackAccount?.bankName || '',
  };
}

export function pickedPartyFields(option, type, parties, previous, countries) {
  if (type === 'SHIPPER') return shipperFields(option, parties.find((party) => party.id === option.partyId), previous);
  if (type === 'SUBAGENT') {
    return {
      subAgentId: option.partyId,
      subAgentName: option.partyName,
      subAgentAddress1: [option.address1, option.address2, option.city, option.state, option.pinCode, option.country].filter(Boolean).join(', '),
    };
  }
  return {
    consigneeId: option.partyId,
    consigneeName: option.partyName,
    consigneeAddress1: option.address1 || '',
    consigneeAddress2: option.address2 || '',
    // Address 3 is the city and Address 4 the state of the consignee, as iCAFFE fills them. Both are written every
    // time: before, Address 3 was emptied (the city never reached the Shipping Bill) and Address 4 kept the text of
    // the consignee chosen before.
    consigneeAddress3: String(option.city || '').trim(),
    consigneeAddress4: String(option.state || '').trim(),
    consigneeCity: option.city || '',
    // the party keeps the country as its code: the name box shows the name
    consigneeCountry: countryByCode(countries, option.country)?.name || option.country || '',
    consigneeCountryCode: option.country || '',
  };
}

// what the operator should know about the exporter just picked: a part of the address that had no room on the two
// lines, an AD code that was changed or removed, branch codes that may not be DGFT's
export function exporterPickNotes(option, parties, job) {
  const party = parties.find((one) => one.id === option.partyId);
  return [
    addressLostMessage(addressInTwoLines(option.address1, option.address2).lost),
    adCodeChangeMessage(party?.adCodes, job.adCode),
    repeatedBranchMessage(party?.branches),
  ].filter(Boolean);
}

function PartyOption({ option }) {
  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col">
      <span className="tw:truncate tw:font-semibold tw:text-primary">{option.partyName}</span>
      <span className="tw:whitespace-normal tw:text-[11px] tw:text-muted-foreground">{option.branchSrNo ? `${option.branchSrNo} - ` : ''}{branchAddressText(option)}</span>
    </div>
  );
}

// type: SHIPPER | SUBAGENT | CONSIGNEE. A typed name is kept as typed (and unlinks the party) until one is picked.
export function PartySelect({ parties, countries, type, exportData, setExportData, id }) {
  const role = PARTY_ROLES[type];
  const [query, setQuery] = useState('');
  const options = useMemo(() => partyOptions(parties, type), [parties, type]);
  const matches = useMemo(() => (query
    ? options.filter((option) => includesText(option.partyName, query) || includesText(option.address1, query)).slice(0, MAX_ROWS)
    : []), [options, query]);

  const typeName = (name) => {
    setQuery(name);
    setExportData((prev) => ({ ...prev, [role.nameKey]: name, [role.idKey]: null }));
  };

  return (
    <ComboInput
      id={id}
      required={role.required}
      {...sbLimit(SB_HEADER_LIMITS[role.nameKey], exportData[role.nameKey] || '')}
      placeholder={`Search ${type}...`}
      listClassName="tw:min-w-80"
      options={matches}
      filter={() => true}
      limit={MAX_ROWS}
      getValue={(option) => option.partyName}
      renderOption={(option) => <PartyOption option={option} />}
      value={exportData[role.nameKey] || ''}
      onValueChange={typeName}
      onFocus={() => setQuery('')}
      onSelect={(option) => {
        if (type === 'SHIPPER') exporterPickNotes(option, parties, exportData).forEach((note) => toast(note, { icon: '⚠️', duration: 12000 }));
        setExportData((prev) => ({ ...prev, ...pickedPartyFields(option, type, parties, prev, countries) }));
      }}
    />
  );
}
PartySelect.floatsLabel = true;
