import { useMemo, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/utils';
import { asList } from '@/utils/asList';
import { igstBasisOf } from '@/utils/exportFob';
import { isF7 } from '@/utils/f7Lookups';
import { detailsLostWithN, indianStates, isListedUnit, manualPmvFill, rateForTotal, stateByName, withSourceState, withTypedState } from '@/utils/exportItemForm';
import { isNfeiJob } from '@/utils/exportSchemeParts';
import { Button, Checkbox, ComboInput, Field, Input, NumberInput, SelectBox } from '@/components/ui';
import { PanelBand } from '../../ExportInvoiceTabParts/sections/FormPanel';
import SegmentedChoice from '../../ExportInvoiceTabParts/sections/SegmentedChoice';
import ArrangeDescWindow from './ArrangeDescWindow';
import { districtsOf } from '../districtCodes';
import { detailCount } from '../itemDetailWindows';
import { FORM_TARGET } from '../hooks/useItemPopups';
import ItemSwitch from './ItemSwitch';
import MustFill from '../../../MustFill';
import ItemActionsBar from './ItemActionsBar';
import ItemDetailWindow from './ItemDetailWindow';
import { SB_ITEM_LIMITS, sbLimit } from '../../../sbTextLimits';
import { fieldsFromTariffLine, tariffLineOf } from '../tariffLines';

const END_USE_OPTIONS = [
  ['GNX100', 'Generic -For Consumer use under commercial distribution'],
  ['GNX200', 'Generic -For Commercial Assembly or processing'],
  ['GNX300', 'Generic -For use as Fertilizers or soil promoters'],
  ['GNX600', 'Generic -For Repair or Refurbishing as defective or second hand goods'],
  ['GNX650', 'Generic -For Recycling or Recovery'],
  ['GNX680', 'Generic -For Disposal as waste'],
  ['GNX700', 'Generic -For Public Display or Exhibition'],
  ['GNX810', 'Generic -For Research & Development'],
  ['GNX815', 'Generic -For Medical Or Biomedical Research'],
  ['GNX915', 'Generic -For display as a Trophy'],
].map(([value, label]) => ({ value, label }));
const IGST_STATUSES = ['Select', 'Not Applicable (NA)', 'Export Under Bond (LUT)', 'Export Against Payment (P)'];
const PMV_OPTIONS = [['Percentage', '%'], ['Manual', 'Manual']];
const BODY = 'tw:flex tw:min-w-0 tw:flex-col tw:gap-1.5 tw:px-2.5 tw:py-1.5';
const QUANTITY_FIELDS = [
  { key: 'qty', label: 'Qty', number: true, mustFill: true },
  { key: 'unit', label: 'Qty Unit', className: 'tw:bg-success/10', unitList: true, mustFill: true },
  { key: 'per', label: 'Per', number: true, mustFill: true },
  { key: 'rate', label: 'Rate', number: true, mustFill: true },
  { key: 'rateUnit', label: 'Rate UQC', className: 'tw:bg-success/10', unitList: true, mustFill: true },
  { key: 'totalFc', label: 'Total FC', number: true, labelWidth: '70px', className: 'tw:font-bold' },
];
const PMV_FIELDS = [
  { key: 'pmvPer', label: 'PMV %' },
  { key: 'pmv', label: 'PMV/Unit' },
  { key: 'totalPmv', label: 'Total PMV', labelWidth: '70px' },
];

// a unit of the list is one whose code begins with what was typed (K -> KGS, KLR, KME ...)
const unitMatches = (unit, query) => String(unit.value || '').toUpperCase().startsWith(String(query || '').trim().toUpperCase());
const stateMatches = (state, query) => state.stateName?.toLowerCase().includes(query.toLowerCase()) || state.taxCode?.includes(query);
const stateOption = (state) => (
  <span className="tw:flex tw:flex-col">
    <b className="tw:text-[11px] tw:text-primary">{state.stateName}</b>
    <span className="tw:text-[10px] tw:text-muted-foreground">Code: {state.taxCode}</span>
  </span>
);
const schemeCodeOf = (scheme) => String(scheme || '').split(' ')[0] || '';
const schemeDescriptionOf = (scheme) => String(scheme || '').split('-').slice(1).join('-').trim();

function SearchButton({ title, onClick }) {
  return <Button variant="ghost" size="icon-sm" tabIndex={-1} title={title} aria-label={title} onClick={onClick}><Info className="tw:text-primary" /></Button>;
}

// The must-fill boxes of the item are marked while they are empty (MustFill). A blank form for a new item stays
// quiet; the marks come once a saved item is opened or the new one is begun.
const BEGUN_BY = ['scheme', 'ritc', 'desc', 'qty', 'rate'];
const marksAreOn = (ctx) => Boolean(ctx.editing) || BEGUN_BY.some((key) => String(ctx.formData[key] ?? '').trim() !== '');

function ItemDetailsFields({ ctx }) {
  const { exportData, formData, setFormData, handleFormChange, schemesList, unitsMaster, openSchemeSearch, openRitcSearch, showCcr, editing, fillFromTemplate, nextItemSr } = ctx;
  const [isArrangingDesc, setIsArrangingDesc] = useState(false);
  // the units of Masters > UQC that are in use, in the master's own order (KGS, PCS, NOS ... first)
  const unitOptions = useMemo(() => asList(unitsMaster).filter((unit) => unit.isActive !== false && unit.uqcCode)
    .map((unit) => ({ value: String(unit.uqcCode).toUpperCase(), label: unit.description || '' })), [unitsMaster]);
  const unitCodes = useMemo(() => new Set(unitOptions.map((unit) => unit.value)), [unitOptions]);
  // iCAFFE's rules of the two unit boxes: a unit that is not in the unit list is refused and the box emptied
  // ("Invalid Quantity Unit!"), and a Qty Unit that was changed becomes the Rate UQC as well
  const unitAtFocus = useRef({});
  const unitOf = (key) => String(formData[key] ?? '').trim().toUpperCase();
  const leaveUnitBox = (key) => {
    const unit = unitOf(key);
    if (!isListedUnit(unit, unitCodes)) {
      toast.error(`${key === 'unit' ? 'Invalid Quantity Unit!' : 'Invalid Rate Unit!'} ${unit} is not in Masters > UQC.`);
      handleFormChange(key, '');
      return;
    }
    if (key === 'unit' && unit && unit !== unitAtFocus.current.unit) handleFormChange('rateUnit', unit);
  };
  const ritcWhenEntered = useRef(null);
  const nfei = isNfeiJob(exportData);
  const marked = marksAreOn(ctx);
  const invoices = exportData?.invoices || [];
  const invoiceOptions = invoices.length
    ? invoices.map((invoice, index) => ({ value: String(index + 1), label: `${index + 1} - ${invoice.no || 'NEW'}` }))
    : [{ value: '1', label: '1 - NEW' }];

  const completeScheme = () => {
    const code = String(formData.scheme || '').trim();
    if (!code || code.includes('-')) return;
    const found = schemesList.find((scheme) => scheme.code === code);
    if (found) handleFormChange('scheme', `${found.code} - ${found.desc}`);
    else if (schemesList.length) toast.error(`Scheme ${code} is not in the scheme list`);
  };
  // A RITC that was just typed or changed brings its description and unit from the tariff. Passing through the box
  // without changing it brings nothing, so an item that is being corrected keeps its own description.
  const completeRitc = async () => {
    const ritc = String(formData.ritc || '').replace(/\D/g, '');
    if (ritc.length !== 8 || ritc === ritcWhenEntered.current) return;
    ritcWhenEntered.current = ritc;
    try {
      const line = await tariffLineOf(ritc);
      if (!line) { toast(`RITC ${ritc} is not in the Tariff master - check the code`, { icon: 'ℹ️' }); return; }
      // the description and unit still come, but the operator is told the code is no longer one of the tariff
      if (line.isOld) toast(`RITC ${ritc} is marked as an old code in the Tariff master - it has left the customs tariff. Check the code before filing.`, { icon: '⚠️', duration: 9000 });
      Object.entries(fieldsFromTariffLine(formData, line)).forEach(([field, value]) => handleFormChange(field, value));
    } catch (error) {
      toast.error(`The Tariff master could not be read: ${error.message}`);
    }
  };
  const searchRitc = () => {
    const typed = formData.ritc || '';
    if (typed.length < 2) {
      toast.error('Please enter at least 2 digits to search RITC');
      return;
    }
    openRitcSearch(FORM_TARGET, typed);
  };
  // F7 on a box is iCAFFE's help key: it opens the search the button beside the box opens
  const f7Opens = (event, openSearch) => {
    if (!isF7(event)) return;
    event.preventDefault();
    openSearch();
  };
  const numberBox = (key, extra = {}) => (
    <NumberInput align="right" value={formData[key] ?? ''} onValueChange={(value) => handleFormChange(key, value)} {...extra} />
  );
  // A Total FC typed by hand works the Rate back from it (total x per / qty), as in iCAFFE; the Rate is kept whole so
  // that qty x rate / per stays the typed total. Without a quantity there is nothing to work from and the total stays.
  const typeTotalFc = (value) => setFormData((previous) => {
    const rate = rateForTotal(value, previous.qty, previous.per);
    return rate ? { ...previous, totalFc: value, rate } : { ...previous, totalFc: value };
  });
  // A quantity typed on a line that already has its Total FC keeps that total and works the Rate again, as iCAFFE
  // does: the value of the line is what the invoice says, the quantity only spreads it. A new line has no total yet,
  // so there the quantity is just a quantity and the total comes from qty x rate.
  const typeQty = (value) => setFormData((previous) => {
    const rate = rateForTotal(previous.totalFc, value, previous.per);
    return rate ? { ...previous, qty: value, rate } : { ...previous, qty: value };
  });
  // As in iCAFFE: with "%" the percentage is typed and the two PMV figures are worked out (their boxes are locked);
  // with "Manual" the figures are typed and the percentage box is locked. Leaving a typed figure fills the other one
  // of the pair when it is still empty.
  const pmvByPercent = formData.pmvOption === 'Percentage';
  const pmvBoxProps = (key) => {
    const locked = key === 'pmvPer' ? !pmvByPercent : pmvByPercent;
    if (locked) return { readOnly: true, tabIndex: -1, title: key === 'pmvPer' ? 'PMV is typed by hand: choose % to work it out from a percentage' : 'Worked out from PMV %: choose Manual to type it' };
    return key === 'pmvPer' ? {} : { onBlur: () => setFormData((previous) => ({ ...previous, ...manualPmvFill(previous) })) };
  };
  const quantityBoxProps = {
    qty: { onValueChange: typeQty, title: 'On a line that has its Total FC, the total stays and the Rate is worked out again' },
    totalFc: { decimals: 2, onValueChange: typeTotalFc, title: 'Typed here, the Rate is worked out from it (total x per / qty)' },
  };

  return (
    <div className={BODY}>
      <div className="tw:grid tw:grid-cols-1 tw:items-center tw:gap-x-3 tw:gap-y-1.5 tw:md:grid-cols-2 tw:lg:grid-cols-[1.1fr_.6fr_2fr_1.6fr]">
        <Field label="Inv Sr No" labelWidth="86px">
          <SelectBox className="tw:font-bold tw:text-primary" options={invoiceOptions} value={String(formData.invSr || 1)} onValueChange={(serial) => handleFormChange('invSr', serial)} />
        </Field>
        <Field label="Item Sr" labelWidth="46px">
          <Input readOnly={!editing} title={editing ? 'Item serial in this invoice' : 'A new item gets the next serial'} value={editing ? formData.itemSr ?? '' : nextItemSr(formData.invSr)} onChange={(event) => handleFormChange('itemSr', event.target.value)} />
        </Field>
        <MustFill on={marked}><Field label="Scheme" labelWidth="54px">
          <Input data-allow-text="" className="tw:w-[82px] tw:flex-none" value={schemeCodeOf(formData.scheme)} readOnly={nfei}
            title={nfei ? 'NFEI is Yes on the SB Header: every item is scheme 99' : 'F7: search the scheme codes'}
            onKeyDown={(event) => f7Opens(event, () => { if (!nfei) openSchemeSearch(FORM_TARGET); })}
            onChange={(event) => handleFormChange('scheme', event.target.value)} onBlur={completeScheme} />
          {!nfei && <SearchButton title="Search scheme codes" onClick={() => openSchemeSearch(FORM_TARGET)} />}
          <Input readOnly tabIndex={-1} title="Scheme description" value={schemeDescriptionOf(formData.scheme)} />
        </Field></MustFill>
        <MustFill on={marked}><Field label="RITC" labelWidth="34px">
          <Input maxLength={8} title="F7: search the RITC codes (type at least 2 digits first)" value={formData.ritc || ''} onChange={(event) => handleFormChange('ritc', event.target.value)}
            onKeyDown={(event) => f7Opens(event, searchRitc)}
            onFocus={() => { ritcWhenEntered.current = String(formData.ritc || '').replace(/\D/g, ''); }} onBlur={completeRitc} />
          <SearchButton title="Search RITC" onClick={searchRitc} />
          <Button variant="warning" tabIndex={-1} title="Compulsory compliance requirements of this RITC" onClick={() => showCcr(formData)}>CCRs</Button>
        </Field></MustFill>
      </div>
      <MustFill on={marked}><Field label="Description" labelWidth="86px">
        <Input data-allow-text="" {...sbLimit(SB_ITEM_LIMITS.desc, formData.desc ?? '')} className="tw:border-success tw:bg-success/10" value={formData.desc ?? ''} onChange={(event) => handleFormChange('desc', event.target.value)} />
        <Button tabIndex={-1} title="Fill this form from a saved item template" onClick={fillFromTemplate}>Templates</Button>
        <Button tabIndex={-1} title="Type or paste a long description: 120 characters go to customs, the rest to the checklist" onClick={() => setIsArrangingDesc(true)}>Arrange Desc</Button>
      </Field></MustFill>
      {isArrangingDesc && (
        <ArrangeDescWindow formData={formData} onClose={() => setIsArrangingDesc(false)}
          onArranged={(arranged) => setFormData((previous) => ({ ...previous, ...arranged }))} />
      )}
      <Field label="Checklist" labelWidth="86px">
        <Input data-allow-text="" placeholder="only printed on the checklist, not sent to customs" value={formData.chkDesc ?? ''} onChange={(event) => handleFormChange('chkDesc', event.target.value)} />
      </Field>
      <div className="tw:grid tw:grid-cols-1 tw:items-center tw:gap-x-3 tw:gap-y-1.5 tw:sm:grid-cols-2 tw:md:grid-cols-3 tw:xl:grid-cols-6">
        {QUANTITY_FIELDS.map(({ key, label, number, unitList, mustFill, labelWidth = '62px', className }) => (
          <MustFill key={key} on={Boolean(marked && mustFill)} number={number}><Field label={label} labelWidth={labelWidth}>
            {number && numberBox(key, { className, ...quantityBoxProps[key] })}
            {/* the unit boxes list the unit codes that begin with what is typed, as iCAFFE's Qty Unit box does */}
            {unitList && (
              <ComboInput upper {...sbLimit(SB_ITEM_LIMITS[key], formData[key] ?? '')} className={cn('tw:[&_input]:bg-success/10', className)} listClassName="tw:min-w-52"
                options={unitOptions} filter={unitMatches} value={formData[key] ?? ''} onValueChange={(code) => handleFormChange(key, code)}
                onFocus={() => { unitAtFocus.current[key] = unitOf(key); }} onBlur={() => leaveUnitBox(key)} />
            )}
            {!number && !unitList && <Input data-allow-text="" {...sbLimit(SB_ITEM_LIMITS[key], formData[key] ?? '')} className={className} value={formData[key] ?? ''} onChange={(event) => handleFormChange(key, event.target.value)} />}
          </Field></MustFill>
        ))}
        <Field label="PMV" labelWidth="62px">
          <SegmentedChoice title="PMV as % of value or typed by hand (arrow keys / P / M)" value={formData.pmvOption} options={PMV_OPTIONS} onChange={(option) => handleFormChange('pmvOption', option)} />
        </Field>
        {PMV_FIELDS.map(({ key, label, labelWidth = '62px' }) => (
          <Field key={key} label={label} labelWidth={labelWidth}>{numberBox(key, pmvBoxProps(key))}</Field>
        ))}
        <Field label="FOB ₹" labelWidth="62px" className="tw:sm:col-span-2">
          <Input readOnly tabIndex={-1} className="tw:text-right tw:font-bold" title="Item FOB (INR), worked out from the invoice" value={formData.itemFob ?? ''} />
        </Field>
      </div>
    </div>
  );
}

function GstOriginFields({ ctx }) {
  const { formData, setFormData, handleFormChange, states } = ctx;
  const igstPaid = /\(P\)/.test(String(formData.igstPayStatus || ''));
  const districtOptions = districtsOf(formData.stateCode).map(([code, name]) => ({ value: code, label: `${name} (${code})` }));
  const districtPrompt = formData.stateCode ? 'Select district' : 'Pick state first';
  const marked = marksAreOn(ctx);
  const pickState = (state) => setFormData((previous) => withSourceState(previous, state, districtsOf(state.taxCode)));
  const typeState = (name) => setFormData((previous) => withTypedState(previous, name, states, districtsOf));
  // the start of a name is enough when only one state begins with it
  const completeState = () => {
    if (formData.stateCode && stateByName(states, formData.sourceState)?.stateName === formData.sourceState) return;
    const state = stateByName(states, formData.sourceState, true);
    if (state) pickState(state);
    else if (String(formData.sourceState || '').trim() && !formData.stateCode && states.length) toast.error(`"${formData.sourceState}" is not a state - pick it from the list`);
  };
  const igstBox = (key, extra) => (
    <NumberInput align="right" disabled={!igstPaid} value={formData[key] || ''} onValueChange={(value) => handleFormChange(key, value)} {...extra} />
  );
  // the taxable value is typed only when the invoice says MANUAL; with CIF / FOB the screen works it out
  const igstBasis = igstBasisOf((ctx.exportData?.invoices || [])[(parseInt(formData.invSr, 10) || 1) - 1]);
  const taxableWorkedOut = igstPaid && igstBasis !== 'MANUAL';
  const taxableTitle = taxableWorkedOut
    ? `Worked out from the item's ${igstBasis} value ("IGST Based On" on the invoice). Choose MANUAL there to type it.`
    : 'IGST taxable value (INR)';

  return (
    <div className="tw:grid tw:grid-cols-1 tw:items-center tw:gap-x-3 tw:gap-y-1.5 tw:px-2.5 tw:py-1.5 tw:md:grid-cols-2 tw:lg:grid-cols-4">
      <MustFill on={marked}><Field label="End Use" labelWidth="86px">
        <ComboInput upper placeholder="e.g. GNX100" {...sbLimit(SB_ITEM_LIMITS.endUse, formData.endUse || '')} listClassName="tw:min-w-80" options={END_USE_OPTIONS}
          value={formData.endUse || ''} onValueChange={(code) => handleFormChange('endUse', code.toUpperCase())} />
      </Field></MustFill>
      <MustFill on={marked}><Field label="IGST Status" labelWidth="86px">
        <SelectBox options={IGST_STATUSES} value={formData.igstPayStatus} onValueChange={(status) => handleFormChange('igstPayStatus', status)} />
      </Field></MustFill>
      <Field label="Taxable ₹" labelWidth="86px">{igstBox('taxableValue', { readOnly: taxableWorkedOut, tabIndex: taxableWorkedOut ? -1 : undefined, title: taxableTitle })}</Field>
      {/* against payment of IGST the rate must be given: an invoice that prints none leaves it for the operator */}
      <MustFill on={Boolean(marked && igstPaid)} number><Field label="IGST % / ₹" labelWidth="86px">
        {igstBox('igstRate', { className: 'tw:w-[30%] tw:flex-none', title: 'IGST rate % - needed when the IGST Status is Export Against Payment (P)' })}
        {igstBox('igstAmt', { title: 'IGST amount (INR)' })}
      </Field></MustFill>
      <MustFill on={marked}><Field label="Source State" labelWidth="86px">
        <ComboInput placeholder="State Name" options={indianStates(states)} getValue={(state) => state.stateName} filter={stateMatches} renderOption={stateOption}
          value={formData.sourceState} onValueChange={typeState} onSelect={pickState} onBlur={completeState} />
        <Input readOnly tabIndex={-1} className="tw:w-10 tw:flex-none tw:text-center" title="State code" value={formData.stateCode || ''} />
      </Field></MustFill>
      <MustFill on={marked}><Field label="District" labelWidth="86px">
        <SelectBox clearable clearLabel={districtPrompt} placeholder={districtPrompt} options={districtOptions}
          value={formData.districtCode || ''} onValueChange={(code) => handleFormChange('districtCode', code)} />
      </Field></MustFill>
      <Field label="HAWB No" labelWidth="86px">
        <Input data-allow-text="" {...sbLimit(SB_ITEM_LIMITS.hawb, formData.hawb || '')} value={formData.hawb || ''} onChange={(event) => handleFormChange('hawb', event.target.value.toUpperCase())} />
      </Field>
      <Field label="Total Pkgs" labelWidth="86px">
        <NumberInput decimals={0} align="right" value={formData.totalPkgs || ''} onValueChange={(packages) => handleFormChange('totalPkgs', packages)} />
      </Field>
    </div>
  );
}

// The [Y/N] boxes laid out as iCAFFE's Export item screen: Single Window Details (RoDTEP, SW Info, SW Statement, Supp
// Docs, Re-Export, Manf. Details, then SW Const, SW Prod, SW Ctrl), Other Details (Accessory, Cess, Third Party, AR4,
// Reward) and the line with Add In Template, Add In Middle and Copy Licence.
const SWITCH_GRID = 'tw:grid tw:grid-cols-1 tw:items-center tw:gap-x-3 tw:gap-y-1.5 tw:sm:grid-cols-2 tw:md:grid-cols-3 tw:xl:grid-cols-6';

const SWITCH_NAMES = { manfDetails: 'Manf. Details', reExport: 'Re-Export', swStatement: 'SW Statement', suppDocs: 'Supp Docs' };

function SwitchesFields({ ctx }) {
  const { formData, handleFormChange, editing, setIsSwInfoModalOpen, setIsSwStatementModalOpen, setIsESanchitModalOpen, setIsReExportModalOpen, setDetailWindow } = ctx;
  const changeSwitch = (field, value) => {
    handleFormChange(field, value);
    const lost = value === 'N' ? detailsLostWithN(field, formData) : 0;
    // the documents of the whole SB are not the item's: they stay whatever this box says
    const what = field === 'suppDocs' ? `the ${lost} document(s) added here are` : 'the details filled there are';
    if (lost) toast(`${SWITCH_NAMES[field]} is N: ${what} taken out of this item at ${editing ? 'Modify' : 'Save'}. Type Y to keep them.`, { icon: 'ℹ️', duration: 6000 });
  };
  const detailProps = (key) => ({ onOpen: () => setDetailWindow(key), count: detailCount(key, formData) });
  const singleWindow = [
    { label: 'RoDTEP', field: 'rodtep' },
    { label: 'SW Info', field: 'swInfo', onOpen: () => setIsSwInfoModalOpen(true), count: asList(formData.swInfos).length },
    { label: 'SW Statement', field: 'swStatement', onOpen: () => setIsSwStatementModalOpen(true), count: asList(formData.swStatements).length },
    { label: 'Supp Docs', field: 'suppDocs', onOpen: () => setIsESanchitModalOpen(true), count: asList(formData.eSanchitList).length },
    { label: 'Re-Export', field: 'reExport', onOpen: () => setIsReExportModalOpen(true), count: Array.isArray(formData.reExports) ? formData.reExports.length : 0 },
    { label: 'Manf. Details', field: 'manfDetails', ...detailProps('manf') },
    { label: 'SW Const', field: 'swConst', ...detailProps('swConst') },
    { label: 'SW Prod', field: 'swProd', ...detailProps('swProd') },
    { label: 'SW Ctrl', field: 'swCtrl', ...detailProps('swCtrl') },
  ];
  const other = [
    { label: 'Accessory', field: 'accessory', ...detailProps('accessory') },
    { label: 'Cess', field: 'cess', ...detailProps('cess') },
    { label: 'Third Party', field: 'thirdParty', ...detailProps('thirdParty') },
    { label: 'AR4', field: 'ar4', ...detailProps('ar4') },
    { label: 'STR', field: 'str', ...detailProps('str') },
    { label: 'Reward', field: 'reward' },
  ];
  const boxes = (switches) => switches.map((props) => <ItemSwitch key={props.field} {...props} formData={formData} handleFormChange={changeSwitch} />);

  return (
    <>
      <div className={BODY}>
        <div className={SWITCH_GRID}>{boxes(singleWindow)}</div>
      </div>
      <PanelBand title="Other Details" className="tw:border-t" />
      <div className={BODY}>
        <div className={SWITCH_GRID}>{boxes(other)}</div>
        <div className={SWITCH_GRID}>
          <Field label={<span title="Save / Modify also keeps this item in Masters > Item Template, under its description">Add In Template</span>} labelWidth="112px">
            <Checkbox checked={!!formData.addInTemplate} onCheckedChange={(checked) => handleFormChange('addInTemplate', checked === true)} aria-label="Add in template" />
          </Field>
          <Field label={<span title="The new item goes before this item no of the same invoice">Add In Middle <span className="tw:font-normal tw:text-muted-foreground">[Item No]</span></span>} labelWidth="112px">
            <NumberInput decimals={0} disabled={editing} title={editing ? 'Only for a new item' : undefined} className="tw:w-16 tw:flex-none" value={formData.addInMiddle || ''} onValueChange={(itemNo) => handleFormChange('addInMiddle', itemNo)} />
          </Field>
          <Field label={<span title="Save / Modify gives this item the licence rows of that item no (same invoice)">Copy Licence <span className="tw:font-normal tw:text-muted-foreground">[Item No]</span></span>} labelWidth="112px">
            <NumberInput decimals={0} className="tw:w-16 tw:flex-none" value={formData.copyLicence || ''} onValueChange={(itemNo) => handleFormChange('copyLicence', itemNo)} />
          </Field>
        </div>
      </div>
    </>
  );
}

export default function ItemFormSection({ ctx }) {
  const { editing, formData, setFormData, detailWindow, setDetailWindow } = ctx;
  return (
    // a white box like the SB Header and Invoice forms (a glass-panel would be tinted by the entry screen's CSS)
    <div className="tw:mb-2 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-0 tw:text-entry">
      {detailWindow && (
        <ItemDetailWindow key={detailWindow} which={detailWindow} onClose={() => setDetailWindow('')} formData={formData} setFormData={setFormData} />
      )}
      <PanelBand title="Item Details" className="tw:rounded-t-md" note={editing ? `editing item ${formData.itemSr || ''} of invoice ${formData.invSr || 1}` : 'new item'} />
      <ItemDetailsFields ctx={ctx} />
      <PanelBand title="GST, Origin & Packages" className="tw:border-t" />
      <GstOriginFields ctx={ctx} />
      <PanelBand title="Single Window Details" note="type Y or N · Y (or …) opens the details" className="tw:border-t" />
      <SwitchesFields ctx={ctx} />
      <ItemActionsBar ctx={ctx} />
    </div>
  );
}
