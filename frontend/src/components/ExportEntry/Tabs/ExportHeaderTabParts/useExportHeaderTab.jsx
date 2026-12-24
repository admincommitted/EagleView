import { useEffect } from 'react';
import toast from 'react-hot-toast';
import askConfirm from '@/components/common/askConfirm';
import { isDbkItem, schemeCodeOf } from '../Schemes/schemeUtils';
import { useExportContext } from '../../ExportContext';
import useExportMasters from './hooks/useExportMasters';
import useCitySearch from './hooks/useCitySearch';
import useExporterParty from './hooks/useExporterParty';
import useSbWindows from './hooks/useSbWindows';
import useStateOfOrigin from './hooks/useStateOfOrigin';
import { modeOfLocationIn } from '@/utils/portMode';
import { asNfeiItem } from '@/utils/exportSchemeParts';
import { countryByCode } from '@/utils/nameAndCode';

// Clear empties the SB Header only: the job itself (id, job no, branch, filing details) and the SB-level rows that
// are not header fields (SW statements / info, exchange rows, e-Sanchit of a job read from a file) stay
const KEEP_ON_CLEAR = ['id', 'jobNo', 'jobDate', 'branchId', 'financialYearId', 'status', 'invoices', 'sbNo', 'sbNumber', 'sbDate', 'icegateStatus', 'icegateUniqueId', 'isAmended', 'leoDate', 'enteredBy', '_statements', '_infoTypes', '_exchangeRates', 'eSanchitList', 'docketNo', 'createdAt'];

const todayIso = () => new Date().toISOString().split('T')[0];

// the defaults the screen shows are stored as values too (the SB JSON got an empty exporter class while the box said Private)
const shownDefaults = (mode) => ({ shipperClass: 'P', mercManuf: 'M', shipperGstinType: 'GSTIN', ...(mode === 'AIR' ? { natureOfCargo: 'P' } : {}) });

function clearedHeader(previous) {
  const kept = Object.fromEntries(KEEP_ON_CLEAR.filter((key) => previous[key] !== undefined).map((key) => [key, previous[key]]));
  const mode = previous.shipmentMode || 'AIR';
  return { ...kept, shipmentMode: mode, jobDate: previous.jobDate || todayIso(), ...shownDefaults(mode) };
}

export default function useExportHeaderTab() {
  const { exportData, setExportData, items, setItems, dbkItems } = useExportContext();
  const shipmentMode = exportData.shipmentMode || 'AIR';
  const handleChange = (event) => {
    const { name, value } = event.target;
    setExportData((prev) => ({ ...prev, [name]: value }));
  };
  const setField = (name) => (value) => setExportData((prev) => ({ ...prev, [name]: value }));

  const masters = useExportMasters(shipmentMode);
  const cityEntry = useCitySearch();
  const exporterEntry = useExporterParty(masters.parties);
  const { resetWindows, ...windows } = useSbWindows();

  useEffect(() => {
    setExportData((prev) => {
      const missing = {};
      if (!prev.shipperGstinType) missing.shipperGstinType = 'GSTIN';
      if (!prev.natureOfCargo && (prev.shipmentMode || 'AIR') === 'AIR') missing.natureOfCargo = 'P';
      return Object.keys(missing).length ? { ...prev, ...missing } : prev;
    });
  }, [exportData.id, exportData.jobNo, setExportData]);

  // a state of origin set from the GSTIN comes as the code only: its name is taken from the state master
  const { states } = masters;
  useEffect(() => {
    if (!exportData.stateOriginCode || exportData.stateOriginName || !states.length) return;
    const state = states.find((row) => String(row.taxCode) === String(exportData.stateOriginCode));
    if (state) setExportData((prev) => ({ ...prev, stateOriginName: state.stateName }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a name the user empties is not filled again
  }, [exportData.stateOriginCode, states, setExportData]);

  useStateOfOrigin(states);

  // a consignee country kept as its code only (jobs saved before the name was filled in) shows the country's name
  const { countries } = masters;
  useEffect(() => {
    const code = String(exportData.consigneeCountryCode || '').trim().toUpperCase();
    const name = String(exportData.consigneeCountry || '').trim().toUpperCase();
    if (!code || (name && name !== code)) return;
    const country = countryByCode(countries, code);
    if (country && country.name) setExportData((prev) => ({ ...prev, consigneeCountry: country.name }));
  }, [exportData.consigneeCountryCode, exportData.consigneeCountry, countries, setExportData]);

  // the mode always follows the customs location; a job opened with another mode is put right on screen (and the
  // server does the same when it is saved)
  const { customsPorts } = masters;
  const locationMode = modeOfLocationIn(customsPorts, exportData.customsPortCode);
  useEffect(() => {
    if (!locationMode) return;
    setExportData((prev) => ((prev.shipmentMode || 'AIR') === locationMode ? prev : { ...prev, shipmentMode: locationMode }));
  }, [locationMode, exportData.id, setExportData]);

  // NFEI and scheme 99 go together, as in iCAFFE: Yes puts 99 on every item, No takes it off (the scheme is then
  // chosen again) and empties the NFEI category, which would still be filed
  const changeNfei = async (value) => {
    const list = items || [];
    const others = list.filter((item) => schemeCodeOf(item) && schemeCodeOf(item) !== '99').length;
    if (value === 'Yes') {
      if (others && !(await askConfirm({
        title: 'Set NFEI to Yes?',
        message: `${others} item(s) have another scheme code. An NFEI job carries scheme 99 on every item: their scheme changes to 99 and drawback / RoDTEP is no longer claimed.`,
        okLabel: 'Set NFEI to Yes', cancelLabel: 'Keep No', tone: 'warn',
      }))) return;
      if (list.length) setItems((previous) => previous.map(asNfeiItem));
      setExportData((prev) => ({ ...prev, nfeiFlag: 'Yes' }));
      return;
    }
    const cleared = list.filter((item) => schemeCodeOf(item) === '99').length;
    if (cleared) {
      setItems((previous) => previous.map((item) => (schemeCodeOf(item) === '99' ? { ...item, scheme: '', schemeCode: '' } : item)));
      toast(`Scheme 99 taken off ${cleared} item(s) - choose their scheme code on the Items tab`, { icon: 'ℹ️', duration: 7000 });
    }
    setExportData((prev) => ({ ...prev, nfeiFlag: 'No', nfeiCategory: '', nfeiCategoryCode: '' }));
  };

  const hasDrawback = (items || []).some(isDbkItem) || (dbkItems || []).some((row) => row.dbkNo);
  const totalsFromItems = (items || []).length > 0;

  // Save = a new job (or Ctrl+S); Modify = the changes of a job already saved
  const saveNewJob = () => {
    if (exportData.id) { toast(`Job ${exportData.jobNo || ''} is already saved - use Modify to save your changes`, { icon: 'ℹ️' }); return; }
    window.dispatchEvent(new Event('export-save'));
  };
  const saveChanges = () => {
    if (!exportData.id) { toast('This is a new job - click Save first', { icon: 'ℹ️' }); return; }
    window.dispatchEvent(new Event('export-save'));
  };

  const clearHeader = async () => {
    const goAhead = await askConfirm({
      title: 'Clear the SB Header?',
      message: exportData.id ? `Clear the SB Header fields of job ${exportData.jobNo || ''}? The job stays; nothing is saved until you click Modify.` : 'Clear all SB Header fields?',
      okLabel: 'Clear',
      cancelLabel: 'Keep',
      tone: 'danger',
    });
    if (!goAhead) return;
    setExportData(clearedHeader);
    resetWindows();
    toast.success(exportData.id ? 'SB Header cleared - click Modify to save' : 'SB Header cleared');
  };

  return {
    exportData, setExportData, items, shipmentMode, locationMode, changeNfei, handleChange, setField, hasDrawback, totalsFromItems,
    saveNewJob, saveChanges, clearHeader,
    ...masters, ...cityEntry, ...exporterEntry, ...windows,
  };
}
