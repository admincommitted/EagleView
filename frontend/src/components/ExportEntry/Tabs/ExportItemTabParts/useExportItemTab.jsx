import { useExportContext } from '../../ExportContext';
import { useMasterList } from '../../useExportCalc';
import useSchemeDays from '../../useSchemeDays';
import useItemMasters from './hooks/useItemMasters';
import useItemForm from './hooks/useItemForm';
import useSourceState from './hooks/useSourceState';
import useItemTemplates from './hooks/useItemTemplates';
import useSwInfoRows from './hooks/useSwInfoRows';
import useCessByRitc from './hooks/useCessByRitc';
import useItemCalculations from './hooks/useItemCalculations';
import useItemList from './hooks/useItemList';
import useItemPopups from './hooks/useItemPopups';
import useItemActions from './hooks/useItemActions';
import useItemExcel from './hooks/useItemExcel';

export default function useExportItemTab() {
  const { items, setItems, licenseItems, setLicenseItems, exportData, setExportData, registerPendingEdits, remapItemRows } = useExportContext();
  const masters = useItemMasters();
  const currencies = useMasterList('/masters/currencies');
  const form = useItemForm({ registerPendingEdits });
  useSourceState({ ...form, states: masters.states, exportData });
  const schemeDays = useSchemeDays();
  useSwInfoRows({ ...form, exportData, rodtepsMaster: masters.rodtepsMaster, schemeDays });
  useCessByRitc(form);
  useItemCalculations({ ...form, exportData, drawbacksMaster: masters.drawbacksMaster, currencies });
  const list = useItemList({ ...form, items, setItems, exportData, currencies, remapItemRows, states: masters.states });
  const popups = useItemPopups({ handleFormChange: form.handleFormChange, updateItem: list.updateItem });
  const templates = useItemTemplates(form);
  const itemExcel = useItemExcel({ items, setItems, exportData, schemesList: masters.schemesList });
  const ctx = { items, setItems, licenseItems, setLicenseItems, exportData, setExportData, ...masters, ...form, ...list, ...popups, ...templates, ...itemExcel, schemeDays };
  return { ...ctx, ...useItemActions(ctx) };
}
