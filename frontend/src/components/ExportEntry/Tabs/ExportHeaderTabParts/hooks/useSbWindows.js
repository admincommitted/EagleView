import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import askConfirm from '@/components/common/askConfirm';
import { useExportContext } from '../../../ExportContext';
import { sealTypeHasDetails } from '../sections/SealDetailsWindow';

export const EMPTY_ETP = {
  JobNo: '', JobDate: '', SiteId: '', GatewayPort: '', StuffPort: '', CarrierCode: '', PortOfDischarge: '', CarrierNumber: '',
  BondCode: '', BondNumber: '', BondDate: '', BondSite: '', ExpTransShippmentDate: '', ExpTransShippmentNo: '', AirWayBillNo: '',
};

const FACTORY_ADDRESS_PROMPT = { title: 'Confirm Action', message: 'Do you want to save Factory Stuff Address?', okLabel: 'OK', cancelLabel: 'Cancel' };

const listOf = (value) => (Array.isArray(value) ? value : []);
const hasEtp = (details) => Boolean(details) && typeof details === 'object' && Object.values(details).some((value) => String(value ?? '').trim());

// what iCAFFE's ETP window will not save without, in its order
const ETP_NEEDS = [
  ['JobNo', 'Job No'], ['JobDate', 'Job Date'], ['SiteId', 'Site Id'], ['GatewayPort', 'Gateway Port'], ['StuffPort', 'Stuff Port'],
  ['CarrierCode', 'Carrier Code'], ['PortOfDischarge', 'Port Of Discharge'], ['CarrierNumber', 'Carrier Number'],
  ['BondCode', 'Bond Code'], ['BondNumber', 'Bond Number'], ['BondDate', 'Bond Date'], ['BondSite', 'Bond Site'],
];
/** The names of the ETP boxes that are still empty ([] when the details are complete, or nothing is typed at all). */
export const etpMissing = (details) => (hasEtp(details) ? ETP_NEEDS.filter(([key]) => !String(details[key] ?? '').trim()).map(([, label]) => label) : []);

// Y/N switches of the SB2 rows and the windows they open (packing, containers / ULDs, ETP, NFEI category, factory
// address, marks). The rows themselves live in exportData (PackingDetails, Containers, etpDetails ...).
export default function useSbWindows() {
  const { exportData, setExportData } = useExportContext();
  const [packingFlag, setPackingFlag] = useState('N');
  const [containerFlag, setContainerFlag] = useState('N');
  const [etpFlag, setEtpFlag] = useState('N');
  const [etpDetails, setEtpDetails] = useState(EMPTY_ETP);
  const [isPackingModalOpen, setIsPackingModalOpen] = useState(false);
  const [isContainerModalOpen, setIsContainerModalOpen] = useState(false);
  const [isEtpModalOpen, setIsEtpModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isFactoryAddressModalOpen, setIsFactoryAddressModalOpen] = useState(false);
  const [isMarksNoModalOpen, setIsMarksNoModalOpen] = useState(false);
  const [isSealModalOpen, setIsSealModalOpen] = useState(false);

  const sealList = listOf(exportData.sealRows);
  const packingList = listOf(exportData.PackingDetails);
  const containerList = listOf(exportData.Containers);

  // an opened (or new) job brings its own switches and ETP details
  useEffect(() => {
    setPackingFlag(packingList.length || exportData.packingFlag === 'Y' ? 'Y' : 'N');
    setContainerFlag(containerList.length || exportData.containerFlag === 'Y' ? 'Y' : 'N');
    const etp = exportData.etpDetails && typeof exportData.etpDetails === 'object' ? exportData.etpDetails : null;
    setEtpDetails((prev) => (etp ? { ...prev, ...etp } : EMPTY_ETP));
    setEtpFlag(hasEtp(etp) || exportData.etpFlag === 'Y' ? 'Y' : 'N');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a job is loaded or a new one started
  }, [exportData.id, exportData.jobNo]);

  // rowsKey / rowsLabel: the list behind the switch. N with rows still in the list left them on the job and on the
  // Shipping Bill while the switch said N, so N now asks and removes them (Keep leaves the switch on Y).
  const windowFlag = (field, setFlag, openWindow, rowsKey, rowsLabel) => async (value) => {
    const flag = String(value || '').toUpperCase();
    const rowCount = rowsKey ? listOf(exportData[rowsKey]).length : 0;
    if (flag === 'N' && rowCount) {
      const remove = await askConfirm({
        title: `Remove the ${rowsLabel}?`,
        message: `N removes the ${rowCount} ${rowsLabel} row(s) from this job and from the Shipping Bill.`,
        okLabel: 'Remove',
        cancelLabel: 'Keep',
        tone: 'danger',
      });
      if (!remove) return;
      setFlag('N');
      setExportData((prev) => ({ ...prev, [rowsKey]: [], [field]: 'N' }));
      return;
    }
    setFlag(flag);
    setExportData((prev) => ({ ...prev, [field]: flag }));
    if (flag === 'Y') openWindow(true);
  };

  const saveRows = (rowsKey, flagKey, setFlag, setOpen) => (rows) => {
    const flag = rows.length ? 'Y' : 'N';
    setFlag(flag);
    setOpen(false);
    setExportData((prev) => ({ ...prev, [rowsKey]: rows, [flagKey]: flag }));
  };

  // closing with nothing in the list puts the switch back to N
  const closeRows = (rows, flagKey, setFlag, setOpen) => () => {
    setOpen(false);
    if (rows.length) return;
    setFlag('N');
    setExportData((prev) => ({ ...prev, [flagKey]: 'N' }));
  };

  const changeFactoryStuffed = async (value) => {
    setExportData((prev) => ({ ...prev, factoryStuffed: value }));
    if (value === 'Yes' && await askConfirm(FACTORY_ADDRESS_PROMPT)) setIsFactoryAddressModalOpen(true);
  };

  // OK keeps what is typed; with nothing filled the job has no ETP details and the switch is N. Details that are
  // begun have to be complete, as in iCAFFE
  const saveEtp = () => {
    const missing = etpMissing(etpDetails);
    if (missing.length) {
      toast.error(`ETP: ${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} required`);
      return;
    }
    const flag = hasEtp(etpDetails) ? 'Y' : 'N';
    setExportData((prev) => ({ ...prev, etpDetails: flag === 'Y' ? etpDetails : null, etpFlag: flag }));
    setEtpFlag(flag);
    setIsEtpModalOpen(false);
  };
  // Cancel: the window shows the job's own ETP details again, and a switch turned Y with nothing kept goes back to N
  const cancelEtp = () => {
    const kept = hasEtp(exportData.etpDetails) ? exportData.etpDetails : null;
    setEtpDetails(kept ? { ...EMPTY_ETP, ...kept } : EMPTY_ETP);
    setIsEtpModalOpen(false);
    if (kept) return;
    setEtpFlag('N');
    setExportData((prev) => ({ ...prev, etpFlag: 'N' }));
  };
  // N on a job that has ETP details asks and takes them out (they used to stay, and the switch came back as Y)
  const changeEtpFlag = async (value) => {
    const flag = String(value || '').toUpperCase();
    if (flag === 'N' && hasEtp(exportData.etpDetails)) {
      const remove = await askConfirm({ title: 'Remove the ETP details?', message: 'N removes the ETP details from this job.', okLabel: 'Remove', cancelLabel: 'Keep', tone: 'danger' });
      if (!remove) return;
      setEtpDetails(EMPTY_ETP);
      setEtpFlag('N');
      setExportData((prev) => ({ ...prev, etpDetails: null, etpFlag: 'N' }));
      return;
    }
    setEtpFlag(flag);
    setExportData((prev) => ({ ...prev, etpFlag: flag }));
    if (flag === 'Y') setIsEtpModalOpen(true);
  };

  // Seal Type A or S opens Seal Details, as iCAFFE does. Any other type has no seal details: the rows of the job
  // are taken out, after asking (iCAFFE keeps them only for A and S).
  const changeSealType = async (value) => {
    const sealType = String(value || '').toUpperCase();
    if (!sealTypeHasDetails(sealType) && sealList.length) {
      const remove = await askConfirm({
        title: 'Remove the seal details?',
        message: `Seal Details belong to Seal Type A or S. This removes the ${sealList.length} seal row(s) from this job.`,
        okLabel: 'Remove', cancelLabel: 'Keep', tone: 'danger',
      });
      if (!remove) return;
      setExportData((prev) => ({ ...prev, sealType, sealRows: [] }));
      return;
    }
    setExportData((prev) => ({ ...prev, sealType }));
    if (sealTypeHasDetails(sealType)) setIsSealModalOpen(true);
  };
  const saveSeal = (rows) => {
    setExportData((prev) => ({ ...prev, sealRows: rows }));
    setIsSealModalOpen(false);
  };

  const resetWindows = () => {
    setPackingFlag('N');
    setContainerFlag('N');
    setEtpFlag('N');
    setEtpDetails(EMPTY_ETP);
  };

  return {
    packingFlag, containerFlag, etpFlag, etpDetails, setEtpDetails, packingList, containerList,
    factoryStuffed: /^Y/i.test(String(exportData.factoryStuffed || '')) ? 'Yes' : 'No',
    changePackingFlag: windowFlag('packingFlag', setPackingFlag, setIsPackingModalOpen, 'PackingDetails', 'packing'),
    changeContainerFlag: windowFlag('containerFlag', setContainerFlag, setIsContainerModalOpen, 'Containers', 'container / ULD'),
    savePacking: saveRows('PackingDetails', 'packingFlag', setPackingFlag, setIsPackingModalOpen),
    saveContainers: saveRows('Containers', 'containerFlag', setContainerFlag, setIsContainerModalOpen),
    closePacking: closeRows(packingList, 'packingFlag', setPackingFlag, setIsPackingModalOpen),
    closeContainers: closeRows(containerList, 'containerFlag', setContainerFlag, setIsContainerModalOpen),
    changeFactoryStuffed, changeEtpFlag, saveEtp, cancelEtp, resetWindows,
    sealList, changeSealType, saveSeal, isSealModalOpen, setIsSealModalOpen,
    isPackingModalOpen, setIsPackingModalOpen, isContainerModalOpen, setIsContainerModalOpen, isEtpModalOpen, setIsEtpModalOpen,
    isCategoryModalOpen, setIsCategoryModalOpen, isFactoryAddressModalOpen, setIsFactoryAddressModalOpen, isMarksNoModalOpen, setIsMarksNoModalOpen,
  };
}
