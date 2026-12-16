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
// while another save of the screen is on its way, a quiet save looks again this often
const AUTO_SAVE_RETRY_MS = 250;
// once that save has answered, the quiet save waits until the screen shows the answer (the job's new save time):
// it looks again this often, and for this long at most
const ANSWER_SHOWN_RETRY_MS = 40;
const ANSWER_SHOWN_LIMIT_MS = 3000;
// a save that has not answered after this long no longer holds back the other saves (a request has no time limit)
const SAVE_WAIT_LIMIT_MS = 120000;
const MAX_OWN_SAVES_FOLLOWED = 500;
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

const sameJob = (one, other) => one != null && other != null && String(one) === String(other);

// The save times this screen itself gave the job. Each of its own saves moves the job from the save time it was sent
// with to the one the server answered. Rows that waited for their quiet save may go out with the newest state of
// the screen only when every move since they were changed is one of these: then nobody else's save lies in between.
function useOwnSaveTimes() {
  const moves = useRef({ jobId: null, next: new Map() });

  const record = (jobId, from, to) => {
    if (!from || !to || from === to) return;
    if (!sameJob(moves.current.jobId, jobId)) moves.current = { jobId, next: new Map() };
    moves.current.next.set(from, to);
  };

  const leadsTo = (jobId, from, to) => {
    if (from === to) return true;
    if (!sameJob(moves.current.jobId, jobId)) return false;
    let at = from;
    for (let followed = 0; followed < MAX_OWN_SAVES_FOLLOWED && at !== to; followed++) {
      at = moves.current.next.get(at);
      if (at === undefined) return false;
    }
    return at === to;
  };

  return { record, leadsTo };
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
  // The saves that are on their way to the server. A second save sent while one is still out would reach the
  // server with the job as this screen knew it BEFORE that save, and be refused as "changed after you opened it" -
  // changed by yourself, a moment ago. So one save goes at a time: the button says "please wait", a quiet row save
  // waits for the answer.
  const savesOnTheWay = useRef(new Set());
  const isSaving = () => [...savesOnTheWay.current].some((save) => Date.now() - save.startedAt < SAVE_WAIT_LIMIT_MS);
  // the answer of this screen's last save, until the screen shows it: { jobId, shownBefore, at }
  const answerToShow = useRef(null);
  const answerNotShownYet = () => !!answerToShow.current && Date.now() - answerToShow.current.at < ANSWER_SHOWN_LIMIT_MS;
  const ownSaveTimes = useOwnSaveTimes();
  // whose rows are waiting for the quiet save: the job and its save time as the screen had them when the rows were
  // changed, and the save of that render
  const waitingFor = useRef(null);
  // the screen as of its last render: a timer started in an older render finds the newest job and its save here
  const screenNow = useRef(null);
  // (saveJob is declared further down; the effect reads it after the render, when it exists)
  useEffect(() => {
    screenNow.current = { jobId: jobData.id, savedAt: jobData.updatedAt, saveJob };
    // the answer counts as shown as soon as the screen no longer has the save time it had before that answer
    const answer = answerToShow.current;
    if (answer && !(sameJob(answer.jobId, jobData.id) && jobData.updatedAt === answer.shownBefore)) answerToShow.current = null;
  });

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
    ownSaveTimes.record(saved.id, payload._loadedAt, saved.updatedAt);
    // An answer that comes back after another job was opened on the screen belongs to the job that was sent, not to
    // the one showing now: put there, it would give that job the id of the saved one, and its next Save would
    // write it over the saved job.
    const sentJobId = payload.id;
    const shown = screenNow.current;
    if (shown && sameJob(shown.jobId, sentJobId) && saved.updatedAt && saved.updatedAt !== shown.savedAt) {
      answerToShow.current = { jobId: sentJobId, shownBefore: shown.savedAt, at: Date.now() };
    }
    setJobData((job) => (sentJobId && !sameJob(job.id, sentJobId) ? job : {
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
        if (reopen) {
          // the rows changed meanwhile are among the unsaved changes the operator just gave up
          dropWaitingRowsOf(payload.id);
          reloadJob(payload.id);
        }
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

  // True when the waiting rows were changed on this job, and only this screen has saved it between then and the
  // save time given. Then the rows sit on top of everything that save time holds.
  const waitingRowsFit = (jobId, savedAt) => {
    const armed = waitingFor.current;
    return !!armed && sameJob(armed.jobId, jobId) && ownSaveTimes.leadsTo(jobId, armed.savedAt, savedAt);
  };

  // the waiting rows, taken out of the queue (null when nothing waits)
  const takeWaitingRows = () => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = null;
    const waiting = autoSaveChanges.current;
    autoSaveChanges.current = {};
    waitingFor.current = null;
    return Object.keys(waiting).length ? waiting : null;
  };

  // The quiet save of the waiting rows. It waits while another save of this screen is on its way, and until the
  // screen shows that save's answer, so it goes out with the save time that save left behind. It then saves the
  // job as the screen shows it now - unless the screen has moved on to another job, or somebody else's save lies
  // in between: then the rows go as the screen was when they were changed, and the server judges them.
  const runAutoSave = () => {
    if (isSaving() || answerNotShownYet()) {
      autoSaveTimer.current = setTimeout(runAutoSave, isSaving() ? AUTO_SAVE_RETRY_MS : ANSWER_SHOWN_RETRY_MS);
      return;
    }
    const armed = waitingFor.current;
    const screen = screenNow.current;
    const save = screen && waitingRowsFit(screen.jobId, screen.savedAt) ? screen.saveJob : (armed || screen).saveJob;
    save(takeWaitingRows() || {}, true);
  };

  const armAutoSave = () => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(runAutoSave, AUTO_SAVE_DELAY_MS);
  };

  // For a Save from a button: the waiting rows, when they belong on top of the job this Save sends. Rows changed on
  // another job, or before somebody else's save was loaded, are left to their own quiet save.
  const takeWaitingAutoSave = () => (autoSaveTimer.current && waitingRowsFit(jobData.id, jobData.updatedAt) ? takeWaitingRows() : null);

  // put back in front of whatever was changed since: the newer change of the same rows wins
  const giveBackWaitingAutoSave = (waiting) => {
    autoSaveChanges.current = { ...waiting, ...autoSaveChanges.current };
    if (!waitingFor.current) waitingFor.current = { jobId: jobData.id, savedAt: jobData.updatedAt, saveJob };
    armAutoSave();
  };

  const dropWaitingRowsOf = (jobId) => {
    if (waitingFor.current && sameJob(waitingFor.current.jobId, jobId)) takeWaitingRows();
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
    // Rows already waiting that were changed on another job, or on the other side of somebody else's save, must not
    // be mixed with this change: they are sent off first, as the screen was when they were changed.
    const waiting = waitingFor.current;
    const isLaterRender = !!waiting && waitingRowsFit(jobData.id, jobData.updatedAt);
    const isEarlierRender = !!waiting && sameJob(waiting.jobId, jobData.id) && ownSaveTimes.leadsTo(jobData.id, jobData.updatedAt, waiting.savedAt);
    if (waiting && !isLaterRender && !isEarlierRender) waiting.saveJob(takeWaitingRows() || {}, true);
    autoSaveChanges.current = { ...autoSaveChanges.current, ...(isChangeSet(changeSet) ? changeSet : {}) };
    // the newest render that rows were changed in stands for all the waiting rows
    if (!waitingFor.current || isLaterRender) waitingFor.current = { jobId: jobData.id, savedAt: jobData.updatedAt, saveJob };
    armAutoSave();
  };

  return { saveJob, autoSave };
}
