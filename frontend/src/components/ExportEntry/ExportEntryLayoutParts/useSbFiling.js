import { useState } from 'react';
import toast from 'react-hot-toast';
import { downloadBlob } from '@/lib/download';
import { errorMessage } from '@/services/axiosInstance';
import askConfirm from '../../common/askConfirm';
import { validateFullJob } from '../../../utils/calculations';
import { validateIcegateRules } from '../../../utils/IcegateValidators';
import { schemePartProblems } from '../../../utils/exportSchemeParts';
import { loadUnitCodes } from '../../../utils/unitCodes';
import { localSigner, signJsonOnThisPc } from '../../../utils/dscSigner';
import { serverReply } from '../../JobEntry/JobEntryLayoutParts/serverReply';
import { exportEntryApi } from '../exportEntryApi';
import { closeUnlock } from './exportFiledLock';
import { amendmentFields, invoicesWithItems, sbRequestOf } from './sbRequest';
import { withSignature } from './sbSignedOnPc';

const IDLE = { loading: false, result: null, error: null };

// What the screen itself finds before the server is asked: the ICEGATE rules of the boxes and, as iCAFFE does before
// it saves a job, the rows of Rotation / EOU Detail / Job Work. An error here stops Send to ICEGATE and the flat file.
// `masters` = { unitCodes }: the unit codes of the UQC master, when they could be read.
export const screenRuleErrors = ({ exportData, items }, masters) =>
  [...validateIcegateRules(exportData, items, exportData.invoices || []), ...schemePartProblems(exportData, { ...masters, items })].map((error) => `Screen: ${error}`);

// The server makes the Rotation / EOU Detail / Job Work checks as well, in the same words (sbSchemeParts.js): a
// problem both found is shown once, as the server said it.
export const withoutRepeats = (screenErrors, serverErrors) => {
  const saidByServer = new Set(serverErrors || []);
  return screenErrors.filter((error) => !saidByServer.has(String(error).replace(/^Screen: /, '')));
};

// Validate Job / Send to ICEGATE / signed file of the job on the screen.
// screen = { exportData, setExportData, items, dbkItems, licenseItems }; showValidation opens the check window.
export function useSbFiling({ screen, stopForUnsavedEdits, showValidation, saveJob }) {
  const [icegateState, setIcegateState] = useState(IDLE);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [validating, setValidating] = useState(false);
  // EagleView Signer on this PC (its status), or null when it does not run: the submit window then asks the PIN
  const [pcSigner, setPcSigner] = useState(null);
  const { exportData, setExportData, items } = screen;

  const openSubmitWindow = () => {
    setPcSigner(null);
    localSigner(true).then(setPcSigner, () => setPcSigner(null));
    setShowSubmitModal(true);
  };

  // where the file is signed: EagleView Signer on this PC when it runs, else the server's signer (see sbSignedOnPc.js)
  const signingTools = {
    pcSigner: () => localSigner(true),
    fileToSign: (request) => serverReply(exportEntryApi.sbToSign(request)),
    sign: signJsonOnThisPc,
  };
  const nameForSigner = `Shipping Bill ${exportData.jobNo || ''}`.trim();

  const clearIcegateState = () => setIcegateState(IDLE);

  // screen checks + job totals + the ICEGATE pre-check of the JSON that will be sent, in one window
  const validateJob = async () => {
    if (await stopForUnsavedEdits('validate')) return;
    const payload = { ...exportData };
    if (payload.invoices?.length) payload.invoices = invoicesWithItems(payload.invoices, items);
    const jobCheck = validateFullJob(payload, { items, unitCodes: await loadUnitCodes() });
    const screenErrors = validateIcegateRules(exportData, items, exportData.invoices || []);
    const screenFound = [...new Set([...screenErrors, ...jobCheck.errors].map((error) => `Screen: ${error}`))];
    const serverFound = [];
    let warnings = jobCheck.warnings.map((warning) => `Screen: ${warning}`);
    setValidating(true);
    try {
      const reply = await serverReply(exportEntryApi.previewSb(sbRequestOf(screen, { amendment: !!exportData._amend })));
      if (reply.success && reply.validation) {
        serverFound.push(...reply.validation.errors);
        warnings = [...warnings, ...reply.validation.warnings];
      } else {
        serverFound.push(`ICEGATE check: ${reply.error || 'could not build the SB'}`);
      }
    } catch (error) {
      serverFound.push(`ICEGATE check: server not reached (${errorMessage(error)})`);
    } finally {
      setValidating(false);
    }
    const errors = [...withoutRepeats(screenFound, serverFound), ...serverFound];
    if (!errors.length && !warnings.length) toast.success('Job validated - no problems found');
    showValidation({ errors, warnings, title: errors.length ? 'Validate Job - fix before sending' : 'Validate Job' });
  };

  const startIcegateSend = async () => {
    // a job with an SB No was filed - sending it again would file a second Shipping Bill (the server stops it too)
    const filedSbNo = String(exportData.sbNo || exportData.sbNumber || '').trim();
    if (filedSbNo && !exportData._amend) {
      toast.error(`This job already has SB No ${filedSbNo}${exportData.sbDate ? ` dt ${exportData.sbDate}` : ''} - it was filed. For a change click "Unlock for amendment" (top bar) or use Amend in the Export job list.`, { duration: 7000 });
      return;
    }
    if (await stopForUnsavedEdits('check and send the SB')) return;
    // The job is saved first: the SB is made from the SAVED job, so the saved job and this screen must be the same.
    if (!(await saveJob())) {
      toast.error('The job could not be saved, so it was not sent to ICEGATE');
      return;
    }
    const screenErrors = screenRuleErrors(screen, { unitCodes: await loadUnitCodes() });
    let validation = { errors: [], warnings: [] };
    try {
      const reply = await serverReply(exportEntryApi.previewSb(sbRequestOf(screen, { amendment: !!exportData._amend })));
      if (!reply.success) {
        toast.error(`Validation error: ${reply.error || 'could not build the SB'}`);
        return;
      }
      validation = reply.validation || validation;
    } catch (error) {
      toast.error(`Could not validate: ${errorMessage(error)}`);
      return;
    }
    const findings = { errors: [...withoutRepeats(screenErrors, validation.errors), ...validation.errors], warnings: validation.warnings };
    if (findings.errors.length || findings.warnings.length) {
      showValidation({ ...findings, title: 'Shipping Bill - Pre-Validation', onContinue: openSubmitWindow });
      return;
    }
    openSubmitWindow();
  };

  // "Download signed file (not sent)": the SB signed with the token exactly as Confirm Submit signs it, for a check on
  // ICEGATE's signer site - nothing goes to ICEGATE
  const downloadSignedFile = async (profileId, pin) => {
    try {
      const signed = await withSignature(sbRequestOf(screen, { profileId, ...amendmentFields(exportData) }), { pin, forCheck: true, name: nameForSigner }, signingTools);
      if (signed.stopped) {
        toast.error(signed.stopped, { duration: 8000 });
        return;
      }
      const reply = signed.refused || await serverReply(exportEntryApi.signSbFile(signed.request));
      if (!reply.success) {
        toast.error(reply.error || 'The file could not be signed', { duration: 8000 });
        return;
      }
      downloadBlob(new Blob([reply.json], { type: 'application/json' }), reply.fileName);
      if (reply.screenDiffered) toast(`This file is made from the SAVED job. The screen differs from it in: ${reply.screenDiffered.join(', ')}. Save the job and make the file again if the screen is right.`, { duration: 15000 });
      toast.success(`Signed file downloaded (ICEGATE ID ${reply.senderId || '-'}, signed by ${reply.signerCn || '-'}). It was NOT sent to ICEGATE - check it on filesign.icegate.gov.in (Verify).`, { duration: 10000 });
      if (!reply.certificate) toast.error('The signer did not put the certificate in the file - update the signer tool', { duration: 8000 });
    } catch (error) {
      toast.error(`Could not make the signed file: ${errorMessage(error)}`);
    }
  };

  // The submit window passes (profileId, pin, isAmendment, ...): its third value lands in resendOk, as it always did.
  const submitToIcegate = async (profileId, pin, resendOk = false) => {
    setIcegateState({ loading: true, result: null, error: null });
    try {
      const signed = await withSignature(sbRequestOf(screen, {
        indicator: 'P',
        profileId,
        ...(resendOk ? { resendOk: true } : {}),
        ...amendmentFields(exportData),
      }), { pin, name: nameForSigner }, signingTools);
      if (signed.stopped) {
        setIcegateState({ loading: false, result: null, error: signed.stopped });
        return;
      }
      // refused: the server did not make the file to sign - the same answers a refused submit gives
      const reply = signed.refused || await serverReply(exportEntryApi.submitSb(signed.request));
      if (reply.success) {
        setIcegateState({ loading: false, result: reply, error: null });
        setShowSubmitModal(false);
        if (reply.screenDiffered) toast(`The SB was filed from the SAVED job. This screen differed from it in: ${reply.screenDiffered.join(', ')}. Re-open the job to see what was filed.`, { duration: 15000 });
        // the job on screen follows the server (a later Save would send the old empty ICEGATE status back)
        setExportData((job) => {
          const filed = { ...job, icegateStatus: job._amend ? 'Amended' : 'Filed', icegateUniqueId: reply.uniqueId || job.icegateUniqueId, isAmended: !!job._amend };
          if (!filed.status || filed.status === 'DRAFT') filed.status = 'SUBMITTED';
          return closeUnlock(filed);
        });
        return;
      }
      // sent before and accepted by ICEGATE, SB No not back yet: sent again only on the operator's word
      if (reply.sent && !resendOk && await askConfirm({ title: 'Send this SB again?', message: reply.error, okLabel: 'Send again', cancelLabel: 'Do not send', tone: 'danger' })) {
        await submitToIcegate(profileId, pin, true);
        return;
      }
      setIcegateState({ loading: false, result: null, error: reply.error || reply.details?.errorMessage || 'SB Filing failed' });
      if (reply.validation) {
        setShowSubmitModal(false);
        showValidation({ ...reply.validation, title: 'Shipping Bill - Not sent' });
      }
    } catch (error) {
      setIcegateState({ loading: false, result: null, error: `Network error: ${errorMessage(error)}` });
    }
  };

  return {
    icegateState, setIcegateState, clearIcegateState,
    showSubmitModal, setShowSubmitModal, pcSigner,
    validating,
    validateJob, startIcegateSend, downloadSignedFile, submitToIcegate,
  };
}
