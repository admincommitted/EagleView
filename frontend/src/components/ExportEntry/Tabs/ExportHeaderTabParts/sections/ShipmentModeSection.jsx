import { ComboInput, Field, FieldGrid, FlagInput, Input, SelectBox } from '@/components/ui';
import { includesText } from '../headerLists';

const SHIPMENT_MODES = [{ value: 'AIR', label: '✈ AIR' }, { value: 'SEA', label: '⚓ SEA' }, { value: 'LAND', label: '🚚 LAND' }];
const YES_NO = ['N', 'Y'];

const chaFields = (cha) => ({
  chaName: cha?.chaName || '', chaAddress: cha?.chaAddress || '', chaCity: cha?.chaCity || '', chaPin: cha?.chaPin || '',
  chaGstin: cha?.chaGstin || '', chaPhone: cha?.chaPhone || '', chaEmail: cha?.chaEmail || '',
});

function chaOptions(chas, exportData) {
  const options = [...new Map(chas.map((cha) => [cha.chaCode, { value: cha.chaCode, label: `${cha.chaCode} - ${cha.chaName}` }])).values()];
  // a CHA of the job that is not in the CHA master (e.g. read from a file) is still shown
  if (exportData.chaNo && !chas.some((cha) => cha.chaCode === exportData.chaNo)) {
    options.push({ value: exportData.chaNo, label: `${exportData.chaNo}${exportData.chaName ? ` - ${exportData.chaName}` : ''} (not in CHA master)` });
  }
  return options;
}

const matchWarehouse = (warehouse, query) => includesText(warehouse.warehouseName, query) || includesText(warehouse.warehouseCode, query);

const HAND_CARRY_FIELDS = [
  { name: 'pnr', label: 'PNR', placeholder: 'PNR' },
  { name: 'eTicket', label: 'ETICKET', placeholder: 'ETICKET', alias: 'eticket' },
  { name: 'passportNo', label: 'PASSPORT NO', placeholder: 'PASSPORTNO', alias: 'passportno' },
];

function WarehouseFields({ warehouses, exportData, setExportData }) {
  const pickWarehouse = (warehouse) => setExportData((prev) => ({ ...prev, warehousename: warehouse.warehouseName, code: warehouse.warehouseCode }));
  const setText = (key) => (text) => setExportData((prev) => ({ ...prev, [key]: text }));
  return (
    <Field label={<>WareHouse Code <span className="tw:text-[10px] tw:font-normal tw:text-muted-foreground">(Total: {warehouses.length})</span></>}>
      <ComboInput placeholder="WAREHOUSE_NAME" listClassName="tw:min-w-64"
        options={warehouses} filter={matchWarehouse} getValue={(warehouse) => warehouse.warehouseName} getLabel={(warehouse) => `Code: ${warehouse.warehouseCode}`}
        value={exportData.warehousename || ''} onValueChange={setText('warehousename')} onSelect={pickWarehouse} />
      <ComboInput placeholder="CODE" className="tw:w-[76px] tw:flex-none" listClassName="tw:min-w-64"
        options={warehouses} filter={matchWarehouse} getValue={(warehouse) => warehouse.warehouseCode} getLabel={(warehouse) => warehouse.warehouseName}
        value={exportData.code || ''} onValueChange={setText('code')} onSelect={pickWarehouse} />
    </Field>
  );
}

export default function ShipmentModeSection({ ctx }) {
  const { exportData, setExportData, setField, handleChange, warehouses, chas } = ctx;
  const selectCha = (chaNo) => setExportData((prev) => ({ ...prev, chaNo, ...chaFields(chas.find((cha) => cha.chaCode === chaNo)) }));
  const exBondJob = /^Y/i.test(String(exportData.exBondJob || '')) || exportData.exBondJob === true ? 'Y' : 'N';
  const handCarry = exportData.handCarry || 'N';

  return (
    <FieldGrid className="tw:rounded-sm tw:border tw:border-border tw:bg-page tw:px-2 tw:py-1">
      <Field half label="Shipment Mode">
        <SelectBox className="tw:w-full tw:font-semibold" options={SHIPMENT_MODES} value={exportData.shipmentMode || 'AIR'} onValueChange={setField('shipmentMode')} />
      </Field>
      <Field half label="Ex-Bond Job">
        <SelectBox className="tw:w-full" options={YES_NO} value={exBondJob} onValueChange={setField('exBondJob')} />
      </Field>
      {exportData.exBondJob === 'Y' && <WarehouseFields warehouses={warehouses} exportData={exportData} setExportData={setExportData} />}
      <Field half label="Hand Carry">
        <FlagInput value={handCarry} onValueChange={setField('handCarry')} />
      </Field>
      <Field label="CHA No." required>
        <SelectBox required clearable clearLabel="-- SELECT CHA --" placeholder="-- SELECT CHA --" className="tw:w-full"
          options={chaOptions(chas, exportData)} value={exportData.chaNo || ''} onValueChange={selectCha} />
      </Field>
      {exportData.handCarry === 'Y' && HAND_CARRY_FIELDS.map(({ name, label, placeholder, alias }) => (
        <Field key={name} label={label}>
          <Input name={name} placeholder={placeholder} value={exportData[name] || (alias && exportData[alias]) || ''} onChange={handleChange} />
        </Field>
      ))}
    </FieldGrid>
  );
}
