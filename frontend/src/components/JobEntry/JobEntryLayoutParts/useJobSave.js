import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import askConfirm from '../../common/askConfirm';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { jobEntryApi } from '../jobEntryApi';
import { serverReply } from './serverReply';
import { boeTypeOf, shipmentModeOf } from './jobCodes';
import { itemsUnderInvoices, itemTotalOf, savedProblemsMessage, saveProblem } from './saveRules';

const MAX_PATCHED_ITEMS = 25;
const AUTO_SAVE_DELAY_MS = 800;
// a save that has not answered after this long no longer holds back the Save button (a request has no time limit)
const SAVE_WAIT_LIMIT_MS = 120000;
// fields the server changes on every save; they do not make a full save necessary
const SERVER_SET_FIELDS = ['id', 'jobNo', 'updatedAt', 'updatedBy', 'createdBy', 'amendUnlockedAt', 'amendUnlockedBy', 'itemTotal'];

const itemKeyOf = (item) => `${String(item.invSrNo || item.invoiceSrNo || '1').trim()}/${String(item.itemSrNo || item.itemNo || '').trim()}`;

// A click event passed by a button (onClick={saveJob}) is not a set of changes.
const isChangeSet = (value) => value && typeof value === 'object' && !value.nativeEvent && !value.target && !Array.isArray(value);

// What the last successful save wrote. When only some items changed since (same items, same order, same Item Sr Nos,
// header / invoices / documents as saved), an auto-save sends just those items.
function useSavedSnapshot() {
  const snapshot = useRef(null);

  const changedItemsOnly = ({ jobData, esanchitDocs, overrides, allItems, amendMode }) => {
    const saved = snapshot.current;
    if (!saved || !jobData.id || String(saved.id) !== String(jobData.id) || amendMode) return null;
    if (Object.keys(overrides).some((key) => key !== 'items')) return null;
    if ((esanchitDocs || []) !== saved.docs && JSON.stringify(esanchitDocs || []) !== JSON.stringify(saved.docs)) return null;
    for (const key of new Set([...Object.keys(jobData), ...Object.keys(saved.job)])) {
      if (!SERVER_SET_FIELDS.includes(key) && jobData[key] !== saved.job[key]) return null;
    }
    if (!Array.isArray(allItems) || allItems.length !== saved.items.length) return null;
    const changed = [];
    for (let index = 0; index < allItems.length; index++) {
      const item = allItems[index];
      const savedItem = saved.items[index];
      if (item === savedItem) continue;
      if (itemKeyOf(item) !== itemKeyOf(savedItem) || !String(item.itemSrNo || item.itemNo || '').trim()) return null;
      if (JSON.stringify(item) !== JSON.stringify(savedItem)) changed.push(item);
      if (changed.length > MAX_PATCHED_ITEMS) return null;
    }
    return changed.length ? changed : null;
  };

  return { snapshot, changedItemsOnly };
}

async function sendChangedItems(payload, changedItems) {
  try {
    const reply = await serverReply(jobEntryApi.saveChangedItems(payload.id, { _loadedAt: payload._loadedAt, itemTotal: payload.itemTotal, items: changedItems }));
    // refused for a reason (stale, bad value, over the balance) is shown like a full save's answer; "fallback" = do a full save
    return reply && (reply.success || !reply.fallback) ? reply : null;
  } catch {
    return null;
  }
}

export function useJobSave({ jobData, setJobData, items, esanchitDocs, transportMode, beType, filedLock, openWarehouseSelector, reloadJob }) {
  const activeBranch = useWorkspaceStore((state) => state.activeBranch);
  const activeYear = useWorkspaceStore((state) => state.activeYear);
  const { snapshot, changedItemsOnly } = useSavedSnapshot();
  const autoSaveTimer = useRef(null);
  const autoSaveChanges = useRef({});
  const toldToSaveFirst = useRef(false);
  // The saves that are on their way to the server. A second click on Save while one is still out would reach the
  // server with the job as this screen knew it BEFORE that save, and be refused as "changed after you opened it" -
  // changed by yourself, a moment ago. So the button waits for the answer (the quiet row saves are not held back).
  const savesOnTheWay = useRef(new Set());
  const isSaving = () => [...savesOnTheWay.current].some((save) => Date.now() - save.startedAt < SAVE_WAIT_LIMIT_MS);

  useEffect(() => () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current); }, []);

  const buildPayload = (overrides, allItems) => {
    const payload = { ...jobData, ...overrides };
    if (filedLock.amendMode) {
      payload._amendMode = true;
      payload._amendReason = filedLock.amendReason;
    }
    delete payload.filedJson;
    delete payload.hasFiledJson;
    // the version this screen loaded: the server refuses the save when someone saved the job since
    if (payload.id && payload.updatedAt) payload._loadedAt = payload.updatedAt;
    payload.shipmentMode = shipmentModeOf(transportMode);
    payload.boeType = boeTypeOf(beType);
    if (!payload.jobNo) payload.jobNo = 'DRAFT';
    if (activeBranch && !activeBranch.isAll) payload.branchId = activeBranch.id;
    if (activeYear) payload.financialYearId = activeYear.id;
    // a save started from a timer sees the documents of an older render, so the caller may pass the ones it just set
    payload.esanchitDocs = Array.isArray(overrides.esanchitDocs) ? overrides.esanchitDocs : (esanchitDocs || []);
    if (payload._importedItems) payload._importedItems = null;
    if (payload._importedFinalDocs) payload._importedFinalDocs = null;
    payload.itemTotal = itemTotalOf(allItems);
    return payload;
  };

  const confirmDuplicate = (message) => askConfirm({
    title: 'Same invoice / HAWB on another job',
    message,
    note: `${beType === 'X' ? 'An ex-bond repeats the invoice of its warehouse BE and of earlier ex-bonds - that is expected.\n' : ''}Save anyway: this new job is saved.\nDo not save: check the invoice / HAWB first.`,
    okLabel: 'Save anyway',
    cancelLabel: 'Do not save',
  });

  const rememberSaved = (reply, overrides, payload, allItems) => {
    snapshot.current = reply.patched && snapshot.current
      ? { ...snapshot.current, items: allItems }
      : {
        id: reply.data.id,
        job: { ...jobData, ...Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== 'items' && key !== 'esanchitDocs')) },
        docs: payload.esanchitDocs,
        items: allItems,
      };
    const saved = reply.data;
    setJobData((job) => ({
      ...job,
      id: saved.id,
      jobNo: saved.jobNo,
      updatedAt: saved.updatedAt || job.updatedAt,
      updatedBy: saved.updatedBy || job.updatedBy,
      createdBy: saved.createdBy || job.createdBy,
      amendUnlockedAt: saved.amendUnlockedAt || job.amendUnlockedAt,
      amendUnlockedBy: saved.amendUnlockedBy || job.amendUnlockedBy,
    }));
  };

  // Returns the saved job, or null / undefined when it was not saved. `isAuto` saves are quiet: `_notify` names the
  // change to announce once it is saved (errors are always shown).
  const saveJob = async (changeSet = {}, isAuto = false) => {
    let overrides = isChangeSet(changeSet) ? changeSet : {};
    if (!isAuto && isSaving()) {
      toast('Saving... please wait', { icon: '⏳' });
      return null;
    }
    // A Save from a button also carries the row changes still waiting for their quiet save, and that quiet save is
    // called off: sent a moment later it would arrive with the job as it was before this Save, and be refused.
    const waitingRows = isAuto ? null : takeWaitingAutoSave();
    if (waitingRows) overrides = { ...waitingRows, ...overrides };
    let rowsStillWaiting = !!waitingRows;
    const notify = overrides._notify;
    if (notify) {
      overrides = { ...overrides };
      delete overrides._notify;
    }
    const thisSave = { startedAt: Date.now() };
    savesOnTheWay.current.add(thisSave);
    try {
      if (filedLock.isFiledLocked) {
        toast.error(`This BE was ${jobData.icegateStatus} on ICEGATE and is locked. Click "Unlock for amendment" (top bar) to change it.`, { duration: 6000 });
        return null;
      }
      const screenItems = overrides.items || items;
      const allItems = screenItems || jobData.items || [];
      const payload = buildPayload(overrides, allItems);

      const placement = itemsUnderInvoices(payload.invoices, allItems, screenItems);
      if (placement.error) {
        toast.error(placement.error.message, { duration: placement.error.duration });
        return;
      }
      payload.invoices = placement.invoices;

      const problem = saveProblem(payload);
      if (problem) {
        toast.error(problem.message);
        if (problem.needsWarehouseLink) openWarehouseSelector();
        return;
      }

      const changedItems = isAuto ? changedItemsOnly({ jobData, esanchitDocs, overrides, allItems, amendMode: filedLock.amendMode }) : null;
      let reply = changedItems ? await sendChangedItems(payload, changedItems) : null;
      if (!reply) reply = await serverReply(jobEntryApi.saveJob(payload));

      // a new job repeating the invoice / HAWB of another job is saved only when the operator says so
      if (!reply.success && reply.duplicate) {
        if (isAuto || !(await confirmDuplicate(reply.error))) {
          if (!isAuto) toast(`Not saved - ${reply.error}`, { icon: '⚠️', duration: 8000 });
          return null;
        }
        reply = await serverReply(jobEntryApi.saveJob({ ...payload, _dupOk: true }));
      }

      // Saved, but the server could not send the job back (it was busy). The answer still carries what the screen
      // keeps from a save (id, job no, save time), so it is taken like any other saved answer.
      if (!reply.success && reply.saved && reply.data?.id) reply = { ...reply, success: true };

      if (reply.success) {
        rowsStillWaiting = false;
        rememberSaved(reply, overrides, payload, allItems);
        if (!isAuto) toast.success(`Job ${reply.data.jobNo} saved successfully!`);
        else if (notify) toast.success(`${notify} - job ${reply.data.jobNo} saved`, { duration: 4000 });
        return reply.data;
      }
      if (reply.stale) {
        // this screen is behind the saved job: its rows would be refused again a moment later
        rowsStillWaiting = false;
        toast.error(reply.error, { duration: 10000 });
        const reopen = await askConfirm({ title: 'Job changed elsewhere', message: reply.error, note: 'Re-open: the saved job is loaded and your unsaved changes on this screen are lost.', okLabel: 'Re-open the job', cancelLabel: 'Stay here', tone: 'danger' });
        if (reopen) reloadJob(payload.id);
      } else if (Array.isArray(reply.problems) && reply.problems.length) {
        toast.error(savedProblemsMessage(reply.problems), { duration: 12000, className: 'tw:whitespace-pre-line tw:max-w-[560px]' });
      } else {
        toast.error(`${reply.locked ? 'Locked: ' : 'Error saving: '}${reply.error}`, { duration: 7000 });
      }
    } catch (error) {
      console.error(error);
      toast.error('Error saving draft');
    } finally {
      savesOnTheWay.current.delete(thisSave);
      // not saved after all: the rows go back to wait for their quiet save, as if this Save had not been pressed
      if (rowsStillWaiting) giveBackWaitingAutoSave(waitingRows);
    }
    return null;
  };

  const armAutoSave = () => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      autoSaveTimer.current = null;
      const changes = autoSaveChanges.current;
      autoSaveChanges.current = {};
      saveJob(changes, true);
    }, AUTO_SAVE_DELAY_MS);
  };

  // the row changes waiting for their quiet save, taken out of the queue (null when nothing waits)
  const takeWaitingAutoSave = () => {
    if (!autoSaveTimer.current) return null;
    clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = null;
    const waiting = autoSaveChanges.current;
    autoSaveChanges.current = {};
    return Object.keys(waiting).length ? waiting : null;
  };

  // put back in front of whatever was changed since: the newer change of the same rows wins
  const giveBackWaitingAutoSave = (waiting) => {
    autoSaveChanges.current = { ...waiting, ...autoSaveChanges.current };
    armAutoSave();
  };

  // Row changes in 3. Invoices / 4. Items: joined into one quiet save per burst of edits, and only once the job has
  // been saved from the Job Header.
  const autoSave = (changeSet = {}) => {
    if (!jobData.id) {
      if (!toldToSaveFirst.current) {
        toldToSaveFirst.current = true;
        toast('Rows are kept on the screen - press SAVE in 2. Job Header to create the job', { duration: 7000, icon: 'ℹ️' });
      }
      return;
    }
    autoSaveChanges.current = { ...autoSaveChanges.current, ...(isChangeSet(changeSet) ? changeSet : {}) };
    armAutoSave();
  };

  return { saveJob, autoSave };
}
