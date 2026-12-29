// SB Header > Exporter > "DGFT": the public "View Any IEC" page of DGFT for the exporter's IEC. The DGFT captcha is
// shown here and typed by the operator; then the IEC status and the branches DGFT lists come back, and the branch
// chosen is put on the job (Branch Sr No, address, city, state, PIN and the GSTIN when DGFT shows it).
// The Party Master is not changed here: a new branch is added there with its own "Fetch from DGFT".
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, Button, Field, Input, Label, Modal, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui';
import { bestDgftBranch } from '@/utils/exportShipmentRead';
import { addressInTwoLines, rowsWithWords } from '@/utils/partyBranch';
import { mastersFormApi } from '../../../../MDMForms/masterKit/masterRecordsApi';
import { dgftSrNo, up } from '../../../../MDMForms/PartyMasterFormParts/dgftMatch';

// the DGFT calls answer { success, error, ... } also with an HTTP error status
const dgftAnswer = async (request) => {
  try {
    return await request();
  } catch (error) {
    const { response } = error;
    if (!response) return { success: false, error: error.message };
    return response.data && typeof response.data === 'object' ? response.data : { success: false, error: `Server answered HTTP ${response.status}` };
  }
};

// DGFT matches the start of the registered name: it is searched with the first word(s), at least 3 letters
const firstWords = (name) => {
  const words = up(name).replace(/^M\s*\/\s*S\.?\s+/, '').replace(/[^A-Z0-9&.\s-]/g, ' ').split(/\s+/).filter(Boolean);
  let searchText = '';
  for (const word of words) {
    searchText = searchText ? `${searchText} ${word}` : word;
    if (searchText.replace(/[^A-Z0-9]/g, '').length >= 3) break;
  }
  return searchText.replace(/[.\s-]+$/, '') || up(name);
};

const bySrNo = (first, second) => (parseInt(dgftSrNo(first), 10) || 0) - (parseInt(dgftSrNo(second), 10) || 0);

/** The boxes of the job a DGFT branch fills, as choosing a branch of the Party Master fills them. */
export function jobFieldsOfDgftBranch(branch) {
  const lines = addressInTwoLines(branch.address1, branch.address2);
  return {
    shipperBranchSrNo: dgftSrNo(branch),
    shipperAddress1: lines.address1,
    shipperAddress2: lines.address2,
    shipperCity: branch.city || '',
    shipperState: branch.state || '',
    shipperPin: branch.pinCode || '',
    shipperDistrictCode: '', // DGFT names no district; it is chosen on the item, or set on the branch in the Party Master
    ...(branch.gstin ? { shipperGstin: branch.gstin, shipperGstinType: 'GSTIN' } : {}),
  };
}

/**
 * iec, name: the exporter of the job. printed: the address to look for among the DGFT branches ({ address, pinCode,
 * branchCode, gstin } - of the invoice, or of the job as it stands). savedBranches: the exporter's branches in the
 * Party Master. onUse(branch, result) gets the DGFT branch chosen.
 */
// the search box is shown once the list is longer than a glance
const SEARCH_FROM_BRANCHES = 5;

export default function ExporterDgftWindow({ iec, name, printed, savedBranches, onUse, onClose }) {
  const [sessionId, setSessionId] = useState('');
  const [picture, setPicture] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [firm, setFirm] = useState(() => up(name).replace(/[.,\s]+$/, ''));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [chosen, setChosen] = useState(-1);
  const captchaRef = useRef(null);
  const focusCaptcha = () => captchaRef.current?.focus();

  const start = async () => {
    setBusy('start');
    setError('');
    setPicture('');
    setCaptcha('');
    const answer = await dgftAnswer(() => mastersFormApi.dgftIecStart());
    setBusy('');
    if (!answer.success) {
      setError(answer.error || 'Could not open the DGFT site.');
      return;
    }
    setSessionId(answer.sessionId);
    setPicture(answer.captcha);
    setTimeout(focusCaptcha, 50);
  };

  const refresh = async () => {
    if (!sessionId) return start();
    setBusy('refresh');
    setError('');
    setCaptcha('');
    const answer = await dgftAnswer(() => mastersFormApi.dgftIecCaptchaRefresh(sessionId));
    setBusy('');
    if (!answer.success) return start();
    setPicture(answer.captcha);
    return focusCaptcha();
  };

  useEffect(() => { start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- one DGFT session when the window opens

  const branches = useMemo(() => result?.branches || [], [result]);
  // an exporter with dozens of branches: the list is narrowed by typing a part of the address, the PIN, the Sr No
  // or the GSTIN (every word typed has to be in the row). The rows keep their place in the whole list.
  const [find, setFind] = useState('');
  const shown = useMemo(
    () => rowsWithWords(branches, find, (branch) => [dgftSrNo(branch), branch.address, branch.pinCode, branch.gstin || branch.gstinMasked].join(' ')),
    [branches, find],
  );
  const suggestion = useMemo(() => bestDgftBranch(branches, printed || {}), [branches, printed]);
  const savedSrNos = useMemo(() => new Set((savedBranches || []).map((branch) => String(branch.branchSrNo))), [savedBranches]);

  const fetchIec = async (event) => {
    event.preventDefault();
    if (up(firm).length < 3) return setError('Enter at least the first 3 letters of the firm name.');
    if (!captcha.trim()) {
      setError('Type the captcha shown in the picture.');
      return focusCaptcha();
    }
    setBusy('fetch');
    setError('');
    const answer = await dgftAnswer(() => mastersFormApi.dgftIecFetch({ sessionId, iec: up(iec), name: firstWords(firm), captcha: captcha.trim() }));
    setBusy('');
    if (!answer.success) {
      setError(answer.error || 'DGFT fetch failed.');
      setCaptcha('');
      if (answer.captcha) setPicture(answer.captcha);
      else if (/expired/i.test(answer.error || '')) start();
      return focusCaptcha();
    }
    const sorted = [...(answer.branches || [])].sort(bySrNo);
    setResult({ ...answer, branches: sorted });
    setFind('');
    return setChosen(bestDgftBranch(sorted, printed || {}).index);
  };

  const details = result?.details || {};
  const status = details['IEC Status'] || '';
  const isActive = /^(active|valid)/i.test(status);
  const chosenBranch = branches[chosen];

  return (
    <Modal
      open width={920} closeOnOutside={false} onClose={onClose}
      title={<>Fetch IEC from DGFT <span className="tw:text-muted-foreground">for IEC {up(iec)}</span></>}
      footer={(
        <>
          <span className="tw:mr-auto tw:text-[11px] tw:text-muted-foreground">Only this job is changed. Add a new branch to the Party Master from the Party Master itself.</span>
          <Button onClick={onClose}>Close</Button>
          <Button variant="default" disabled={!chosenBranch} onClick={() => onUse(chosenBranch, result)}>Use this branch</Button>
        </>
      )}
    >
      <form onSubmit={fetchIec} className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:border-b tw:border-border tw:pb-3">
        <Field label="Firm name" layout="col" className="tw:min-w-0 tw:flex-[1_1_240px]" note={`DGFT is searched with: ${firstWords(firm) || '-'}`}>
          <Input data-allow-text="" value={firm} placeholder="FIRM NAME" onChange={(event) => setFirm(event.target.value.toUpperCase())} />
        </Field>
        <div className="tw:flex tw:flex-col tw:gap-0.5">
          <Label htmlFor="sb-dgft-captcha">Captcha</Label>
          <div className="tw:flex tw:items-center tw:gap-1.5">
            <div className="tw:flex tw:h-[44px] tw:w-[150px] tw:items-center tw:justify-center tw:overflow-hidden tw:rounded tw:border tw:border-input tw:bg-background">
              {picture
                ? <img src={picture} alt="DGFT captcha" className="tw:max-h-full tw:max-w-full" />
                : <span className="tw:text-[10px] tw:text-muted-foreground">{busy ? 'Loading...' : 'No picture'}</span>}
            </div>
            <Button size="icon" onClick={refresh} disabled={Boolean(busy)} title="New captcha" aria-label="New captcha">
              <RefreshCw className={cn((busy === 'refresh' || busy === 'start') && 'tw:animate-spin')} />
            </Button>
            {/* the Shipping Bill tabs turn typed text into capitals; the DGFT captcha has small letters too */}
            <Input id="sb-dgft-captcha" ref={captchaRef} data-allow-text="" data-keep-case="" className="tw:w-[110px] tw:normal-case" value={captcha} maxLength={6}
              placeholder="Type captcha" autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(event) => setCaptcha(event.target.value)} />
          </div>
        </div>
        <Button type="submit" variant="default" size="lg" disabled={Boolean(busy) || !sessionId}>{busy === 'fetch' ? 'Fetching...' : 'Fetch'}</Button>
      </form>

      {error && <div role="alert" className="tw:rounded tw:border tw:border-destructive/30 tw:bg-destructive/5 tw:px-2.5 tw:py-2 tw:text-[12px] tw:text-destructive">{error}</div>}
      {!result && !error && <div className="tw:text-[12px] tw:text-muted-foreground">Type the captcha from the picture and press Fetch.</div>}

      {result && (
        <>
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2.5">
            <div className="tw:text-sm tw:font-bold">{details['Firm Name'] || up(firm)}</div>
            {status && <Badge variant={isActive ? 'success' : 'danger'}>IEC {status}</Badge>}
          </div>
          {!isActive && status && <div className="tw:text-[12px] tw:font-semibold tw:text-destructive">This IEC is not active at DGFT. Check with the client before filing.</div>}
          {branches.length === 0 && <div className="tw:text-[12px] tw:text-muted-foreground">DGFT shows no branches for this IEC.</div>}
          {branches.length > SEARCH_FROM_BRANCHES && (
            <div className="tw:flex tw:items-center tw:gap-2.5">
              <Input leftIcon={Search} data-allow-text="" aria-label="Search the branches" className="tw:max-w-[380px] tw:normal-case" placeholder="Search address, PIN, Sr No or GSTIN"
                value={find} onChange={(event) => setFind(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter' && shown.length) { event.preventDefault(); setChosen(shown[0].index); } }} />
              <span className="tw:text-[12px] tw:text-muted-foreground">{find.trim() ? `${shown.length} of ${branches.length} branches` : `${branches.length} branches`}</span>
              {find.trim() && <Button size="sm" onClick={() => setFind('')}>Show all</Button>}
            </div>
          )}
          {branches.length > 0 && shown.length === 0 && <div className="tw:text-[12px] tw:text-muted-foreground">No branch has &quot;{find.trim()}&quot; - type less, or press Show all.</div>}
          {shown.length > 0 && (
            <Table className="tw:text-[12px]" containerClassName="tw:max-h-[300px]">
              <TableHeader sticky>
                <TableRow>
                  <TableHead className="tw:w-[40px]" />
                  <TableHead className="tw:w-[60px]">Sr No</TableHead>
                  <TableHead>DGFT address</TableHead>
                  <TableHead className="tw:w-[70px]">PIN</TableHead>
                  <TableHead className="tw:w-[150px]">GSTIN</TableHead>
                  <TableHead className="tw:w-[190px]">Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map(({ row: branch, index }) => (
                  <TableRow key={`${branch.branchCode}-${index}`} className="tw:cursor-pointer" data-state={index === chosen ? 'selected' : undefined} onClick={() => setChosen(index)}>
                    <TableCell className="tw:text-center">
                      <input type="radio" name="dgft-branch" aria-label={`Branch ${dgftSrNo(branch)}`} checked={index === chosen} onChange={() => setChosen(index)} />
                    </TableCell>
                    <TableCell>{dgftSrNo(branch)}</TableCell>
                    <TableCell className="tw:whitespace-normal">{branch.address}</TableCell>
                    <TableCell>{branch.pinCode}</TableCell>
                    <TableCell className="tw:font-mono">{branch.gstin || branch.gstinMasked}</TableCell>
                    <TableCell className="tw:whitespace-normal">
                      {index === suggestion.index && <div className="tw:text-emerald-700">Fits the address: {suggestion.why}</div>}
                      <div className={savedSrNos.has(dgftSrNo(branch)) ? 'tw:text-muted-foreground' : 'tw:text-amber-700'}>
                        {savedSrNos.has(dgftSrNo(branch)) ? 'In the Party Master' : 'Not in the Party Master'}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </Modal>
  );
}
