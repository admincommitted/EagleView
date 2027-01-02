import { useRef } from 'react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/services/axiosInstance';
import askConfirm, { showNotice } from '../../common/askConfirm';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { apportionInvoiceCharges } from '../../../utils/calculations';
import { sb2Problems } from '../../../utils/exportSb2Checks';
import { getMaster } from '../../../utils/masterCache';
import { serverReply } from '../../JobEntry/JobEntryLayoutParts/serverReply';
import { exportEntryApi } from '../exportEntryApi';
import { invoicesWithItems } from './sbRequest';
import { jobSavedNotice } from './jobSavedNotice';
import { LOCKED_SB_MESSAGE, isLockedSb, unlockFields } from './exportFiledLock';
import { savedContainersWithNo, toSavedContainers } from './exportContainers';

const SHOWN_PROBLEMS = 6;

// the unit master as a Set of codes, for the weight Unit of SB2 Details; null when it cannot be read just now (the
// save then takes the unit as typed rather than stopping for a list it cannot see)
async function unitCodes() {
  try {
    const answer = await getMaster('/masters/uqcs');
    const rows = Array.isArray(answer) ? answer : answer?.data;
    const codes = (Array.isArray(rows) ? rows : []).map((row) => String(row.uqcCode || row.code || '').trim().toUpperCase()).filter(Boolean);
    return codes.length ? new Set(codes) : null;
  } catch {
    return null;
  }
}

// a new job has just been given its number: it is said in a window of its own, so that it is not missed
async function tellJobNumber(job, isUpdate) {
  const notice = jobSavedNotice(job, !isUpdate);
  if (notice) await showNotice(notice);
}

function missingFieldMessage(payload) {
  if (!payload.shipmentMode) return 'Shipment Mode is mandatory.';
  if (!payload.shipperId && !String(payload.shipperName || '').trim()) return 'Not saved: select or enter the Exporter (SB Header).';
  if (!payload.consigneeId && !String(payload.consigneeName || '').trim()) return 'Not saved: select or enter the Consignee (SB Header).';
  return '';
}

function problemsMessage(problems) {
  const shown = problems.slice(0, SHOWN_PROBLEMS).map((problem) => `- ${problem}`).join('\n');
  const more = problems.length > SHOWN_PROBLEMS ? `\n...and ${problems.length - SHOWN_PROBLEMS} more` : '';
  return `Not saved - fix these:\n${shown}${more}`;
}

// Items whose Inv Sr is not an invoice of the job: they are saved under invoice 1 (as always), and the Shipping Bill
// check stops them ("Invoice n does not exist") - the operator is told at the save already.
function itemsWithWrongInvoice(invoices, items) {
  const invoiceCount = (invoices || []).length;
  if (!invoiceCount) return [];
  return (items || []).filter((item) => {
    const typed = String(item.invSr ?? '').trim();
    if (!typed) return false;
    const serial = parseInt(typed, 10);
    return !(serial >= 1 && serial <= invoiceCount);
  });
}

const confirmDuplicate = (message) => askConfirm({
  title: 'Same invoice / HAWB on another job',
  message,
  note: 'Save anyway: this new job is saved.\nDo not save: check the invoice / HAWB first.',
  okLabel: 'Save anyway',
  cancelLabel: 'Do not save',
});

// Save Draft of the job on the screen. screen = { exportData, setExportData, items, containers, docs, dbkItems, licenseItems }
export function useExportSave({ screen, stopForUnsavedEdits, onSaved }) {
  const activeBranch = useWorkspaceStore((state) => state.activeBranch);
  const activeYear = useWorkspaceStore((state) => state.activeYear);
  // one save at a time: a double click on Save made two jobs (the first save had not returned the job id yet)
  const saving = useRef(false);
  const { exportData, setExportData, items, containers, docs, dbkItems, licenseItems } = screen;

  const buildPayload = () => {
    const payload = { ...exportData, ...unlockFields(exportData) };
    if (activeBranch && !activeBranch.isAll) payload.branchId = activeBranch.id;
    if (activeYear) payload.financialYearId = activeYear.id;
    if (payload.invoices?.length) payload.invoices = invoicesWithItems(payload.invoices, items);
    else if (items?.length) payload.invoices = [{ invoiceNo: `${payload.jobNo || 'DRAFT'}-INV`, items }];
    // the SB Header list is the one on the screen; when it is empty the containers loaded with the job / read from a
    // file are kept
    // (an EMPTY header list is the operator's word too: the last container removed must stay removed - before, the
    // old rows were sent again and came back on the job and on the SB)
    payload.containers = Array.isArray(payload.Containers) ? toSavedContainers(payload.Containers) : savedContainersWithNo(containers);
    payload.docs = docs;
    payload.dbkItems = dbkItems;
    payload.licenseItems = licenseItems;
    if (payload.invoices) payload.invoices = apportionInvoiceCharges(payload.invoices);
    return payload;
  };

  // answers true when the job was saved (Send to ICEGATE saves first and goes on only then)
  const saveDraft = async () => {
    if (isLockedSb(exportData)) {
      toast.error(LOCKED_SB_MESSAGE, { duration: 8000 });
      return false;
    }
    if (await stopForUnsavedEdits('save the job')) return false;
    if (saving.current) {
      toast('Saving... please wait', { icon: '⏳' });
      return false;
    }
    saving.current = true;
    const isUpdate = !!exportData.id;
    const toastId = toast.loading(isUpdate ? 'Saving changes...' : 'Saving new job...');
    try {
      const payload = buildPayload();
      const missing = missingFieldMessage(payload);
      if (missing) {
        toast.error(missing, { id: toastId });
        return false;
      }
      // what iCAFFE checks before it saves the SB2 tab (package unit, weight unit, AWB / BL number with its date)
      const sb2 = sb2Problems(payload, { uqcCodes: await unitCodes() });
      if (sb2.length) {
        toast.error(problemsMessage(sb2), { id: toastId, duration: 10000 });
        return false;
      }
      if (!payload.jobNo) payload.jobNo = 'DRAFT';

      let reply = await serverReply(exportEntryApi.saveJob(payload));
      // a new job repeating the invoice / HAWB of another job (e.g. a duplicated job) is saved only on the operator's word
      if (!reply.success && reply.duplicate) {
        if (!(await confirmDuplicate(reply.error))) {
          toast(`Not saved - ${reply.error}`, { id: toastId, icon: '⚠️', duration: 8000 });
          return false;
        }
        reply = await serverReply(exportEntryApi.saveJob({ ...payload, _dupOk: true }));
      }

      // The job reached the database, but the server could not send it back (it was busy). The screen keeps what it
      // shows and takes the job's id, number and save stamp from the answer: the next Save then updates this job
      // instead of making a second one.
      if (!reply.success && reply.saved && reply.data?.id) {
        setExportData((current) => ({ ...current, ...reply.data }));
        onSaved();
        toast.success(`Job ${reply.data.jobNo} saved. The server was slow to answer, so the screen was not refreshed.`, { id: toastId, duration: 8000 });
        await tellJobNumber(reply.data, isUpdate);
        return true;
      }

      if (reply.success) {
        toast.success(`Job ${reply.data.jobNo}${isUpdate ? ' updated' : ' saved'} successfully!`, { id: toastId });
        const wrongInvoice = itemsWithWrongInvoice(exportData.invoices, items);
        if (wrongInvoice.length) {
          const shown = wrongInvoice.slice(0, 4).map((item) => `item ${item.itemSr || '?'} (Inv Sr ${item.invSr})`).join(', ');
          toast(`Check the Items tab: ${shown}${wrongInvoice.length > 4 ? ' ...' : ''} - the job has ${exportData.invoices.length} invoice(s). Saved under invoice 1; the Shipping Bill check will not pass until the Inv Sr is corrected.`, { icon: '⚠️', duration: 12000 });
        }
        setExportData(reply.data);
        onSaved();
        await tellJobNumber(reply.data, isUpdate);
        return true;
      }
      if (reply.stale || reply.locked) {
        toast.error(reply.error, { id: toastId, duration: 15000 });
      } else if (Array.isArray(reply.problems) && reply.problems.length) {
        toast.error(problemsMessage(reply.problems), { id: toastId, duration: 10000 });
      } else {
        toast.error(`Error saving draft: ${reply.error || 'unknown error'}`, { id: toastId });
      }
    } catch (error) {
      console.error(error);
      toast.error(`Error saving draft: ${errorMessage(error)}`, { id: toastId });
    } finally {
      saving.current = false;
    }
    return false;
  };

  return { saveDraft };
}
