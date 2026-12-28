// One air consol manifest: the MAWB, its HAWB lines, what the checks of customs say, and the .cgm files made from it.
// Save keeps a draft even when it is incomplete; a file is made only when the checks pass. After customs accepts
// the manifest, more houses go as a Supplementary file, changes as an Amendment and removals as a Delete file.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileCheck, FilePlus2, ListChecks, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import askConfirm from '@/components/common/askConfirm';
import { downloadBlob } from '@/lib/download';
import { cn } from '@/lib/utils';
import { Badge, Button, Checkbox, ComboInput, DateInput, Field, Input, SelectBox } from '@/components/ui';
import { consolManifestApi } from './consolManifestApi';
import FilingsPanel from './FilingsPanel';
import HouseLines from './HouseLines';
import useManifestMasters from './useManifestMasters';
import {
  dayText, digitsOf, EMPTY_MANIFEST, FILE_KIND, mawbHint, mawbText, newHouse, SHIPMENT_TYPE_OPTIONS, statusOf, toForm, toPayload, totalsOf,
} from './manifestConfig';

const WEIGHT_LIMIT_PERCENT = 10;
const upper = (value) => value.toUpperCase();
const lettersAndDigits = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
const customHouseCode = (value) => lettersAndDigits(value).slice(0, 6);
// a box whose code the master does not know gets an amber edge; the words are under it
const UNKNOWN_CODE = 'tw:[&_input]:border-warning';
const warningNote = (text) => (text ? <span className="tw:text-warning">{text}</span> : undefined);
const portCode = (value) => value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
const wholeNumber = (value) => value.replace(/\D/g, '').slice(0, 8);
const weight = (value) => value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
const snapshotOf = (master, houses) => JSON.stringify(toPayload(master, houses));

// A consol agent ID (CARN) is the agent's PAN, then CN, then the place of the custom house: INDEL4 -> ...CNDEL4.
// Customs gives the number on registration, so this is only offered while the box is empty, never filled by itself.
const agentIdFrom = (companyPan, customHouse) => (companyPan && /^IN[A-Z0-9]{4}$/.test(customHouse || '') ? `${companyPan}CN${customHouse.slice(2)}` : '');

function Pill({ good, children }) {
  return (
    <span className={cn('tw:inline-flex tw:items-center tw:gap-1 tw:rounded-sm tw:border tw:px-1.5 tw:py-0.5 tw:text-[11px] tw:font-semibold', good ? 'tw:border-success/30 tw:bg-success/10 tw:text-success' : 'tw:border-destructive/30 tw:bg-destructive/10 tw:text-destructive')}>
      {good ? <CheckCircle2 className="tw:size-3" /> : <AlertTriangle className="tw:size-3" />}{children}
    </span>
  );
}

function Findings({ checks }) {
  if (!checks) return null;
  const { errors = [], warnings = [] } = checks;
  if (!errors.length && !warnings.length) return <div className="tw:text-entry tw:font-semibold tw:text-success">The checks of customs find nothing wrong. The file can be made.</div>;
  return (
    <div className="tw:flex tw:flex-col tw:gap-0.5 tw:text-entry">
      {errors.map((error, index) => <div key={'e' + index} className="tw:text-destructive">{error.code ? `[${error.code}] ` : ''}{error.message}</div>)}
      {warnings.map((warning, index) => <div key={'w' + index} className="tw:text-warning">{warning.code ? `[${warning.code}] ` : ''}{warning.message} (the file can still be made)</div>)}
    </div>
  );
}

const SECTION = 'tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5';
const HEADING = 'tw:mb-2 tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-entry tw:font-extrabold tw:uppercase';

export default function ManifestForm({ id, onSaved, onDeleted, onDirtyChange }) {
  const [manifest, setManifest] = useState(null); // as the server has it; null for a new one
  const [master, setMaster] = useState(EMPTY_MANIFEST);
  const [houses, setHouses] = useState([]);
  const [saved, setSaved] = useState(snapshotOf(EMPTY_MANIFEST, []));
  const [checks, setChecks] = useState(null);
  const [busy, setBusy] = useState('');
  const [kind, setKind] = useState('F');
  const [deleteTicks, setDeleteTicks] = useState([]);
  const [deleteWhole, setDeleteWhole] = useState(false);
  const [companyPan, setCompanyPan] = useState('');
  const masters = useManifestMasters();
  // the manifest that is on screen: a save hands its new id to the page, and that must not load it a second time
  const shownId = useRef(null);

  // puts what the server sent on screen and remembers it as "saved"
  const show = useCallback((loaded) => {
    const form = toForm(loaded);
    shownId.current = loaded && loaded.id ? loaded.id : 'new';
    setManifest(loaded && loaded.id ? loaded : null);
    setMaster(form.master);
    setHouses(form.houses);
    setSaved(snapshotOf(form.master, form.houses));
    setChecks(loaded && loaded.id ? loaded.checks : null);
    // the kind picked stays picked across a save; it only moves when Fresh stops (or starts) being possible
    setKind((current) => (loaded && loaded.filed ? (current === 'F' ? 'S' : current) : 'F'));
    const filedIds = new Set(form.houses.filter((house) => house.state === 'FILED').map((house) => house.id));
    setDeleteTicks((current) => current.filter((houseId) => filedIds.has(houseId)));
    if (!(loaded && loaded.filed)) setDeleteWhole(false);
  }, []);

  useEffect(() => {
    if (String(shownId.current) === String(id)) return undefined;
    let isCurrent = true;
    const load = async () => {
      setBusy('load');
      try {
        const answer = id === 'new' ? await consolManifestApi.defaults() : await consolManifestApi.get(id);
        if (!isCurrent) return;
        show(id === 'new' ? { ...EMPTY_MANIFEST, ...answer.data } : answer.data);
        setCompanyPan(answer.companyPan || '');
      } catch (error) {
        toast.error(error.message);
      } finally {
        if (isCurrent) setBusy('');
      }
    };
    load();
    return () => { isCurrent = false; };
  }, [id, show]);

  const isFiled = Boolean(manifest?.filed);
  const isDeleted = manifest?.status === 'DELETED';
  const isDirty = snapshotOf(master, houses) !== saved;
  const totals = useMemo(() => totalsOf(master, houses), [master, houses]);
  // the page asks before it opens another manifest over unsaved changes
  useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);
  const mawbProblem = mawbHint(master.mawbNo);
  const kindOptions = (isFiled ? ['S', 'A', 'D'] : ['F']).map((value) => ({ value, label: `${value} - ${FILE_KIND[value]}` }));

  const setField = (field, clean) => (event) => {
    const value = typeof event === 'string' ? event : event.target.value;
    setMaster((current) => ({ ...current, [field]: clean ? clean(value) : value }));
  };

  // the HAWBs of this MAWB from Freight > Import Air: new lines are added, lines already here are left as they are
  const fetchFromDockets = async () => {
    if (!digitsOf(master.mawbNo)) { toast.error('Give the MAWB number first'); return; }
    setBusy('dockets');
    try {
      const answer = await consolManifestApi.housesFromDockets(master.mawbNo);
      const here = new Set(houses.map((house) => String(house.hawbNo || '').toUpperCase()));
      const fresh = answer.houses.filter((house) => !here.has(house.hawbNo)).map((house) => newHouse(house));
      const nextHouses = [...houses, ...fresh];
      setHouses(nextHouses);
      // boxes of the MAWB that are still empty take what the dockets say; the totals take the sum of the lines
      const sums = totalsOf(master, nextHouses);
      setMaster((current) => {
        const next = { ...current };
        for (const [field, value] of Object.entries(answer.master || {})) if (!String(next[field] || '').trim() && value) next[field] = value;
        if (!String(next.totalPackages || '').trim() && sums.housePackages) next.totalPackages = String(sums.housePackages);
        if (!String(next.grossWeight || '').trim() && sums.houseWeight) next.grossWeight = sums.houseWeight.toFixed(3);
        return next;
      });
      if (!answer.docketCount) toast.error(`No Import Air docket has MAWB ${mawbText(master.mawbNo)}`);
      else toast.success(`${fresh.length} HAWB line(s) added from ${answer.docketCount} docket(s)`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  // returns the saved manifest, or null when the save did not go through (the message is shown)
  const save = async ({ quiet = false } = {}) => {
    setBusy('save');
    try {
      const payload = toPayload(master, houses);
      const answer = manifest ? await consolManifestApi.update(manifest.id, payload) : await consolManifestApi.create(payload);
      show(answer.data);
      onSaved?.(answer.data);
      if (!quiet) toast.success(`${answer.data.manifestNo} saved`);
      return answer.data;
    } catch (error) {
      toast.error(error.message);
      return null;
    } finally {
      setBusy('');
    }
  };

  const validate = async () => {
    setBusy('check');
    try {
      const answer = await consolManifestApi.check(toPayload(master, houses));
      setChecks(answer.checks);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  const saveFile = (fileName, content) => downloadBlob(new Blob([content], { type: 'text/plain' }), fileName);

  const makeFile = async () => {
    if (kind === 'D') {
      if (!deleteWhole && !deleteTicks.length) { toast.error('Tick the filed HAWB lines to delete, or tick "the whole manifest"'); return; }
      const what = deleteWhole ? `the whole manifest of MAWB ${mawbText(master.mawbNo)} with all its HAWBs` : `${deleteTicks.length} HAWB line(s)`;
      const goAhead = await askConfirm({ title: 'Make a Delete file?', message: `This file asks customs to delete ${what}.`, note: 'Customs deletes a HAWB only while no bill of entry is filed against it.', okLabel: 'Make Delete file', tone: 'danger' });
      if (!goAhead) return;
    }
    // the file is made from what is saved, so what is on screen is saved first
    const current = isDirty || !manifest ? await save({ quiet: true }) : manifest;
    if (!current) return;
    setBusy('file');
    try {
      const options = { kind, ...(kind === 'D' && { houseIds: deleteTicks, deleteMaster: deleteWhole }) };
      const answer = await consolManifestApi.makeFile(current.id, options);
      show(answer.data);
      onSaved?.(answer.data);
      saveFile(answer.filing.fileName, answer.filing.content);
      toast.success(`${answer.filing.fileName} made. Sign it with EagleView Signer, then upload it on ICEGATE.`, { duration: 8000 });
    } catch (error) {
      if (error.data?.checks) setChecks(error.data.checks);
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  const docketNames = (dockets) => dockets.map((docket) => docket.docketNo || docket).join(', ');

  // Tells what happened to the dockets. A docket that carries another IGM number is never changed without asking.
  const tellDockets = async (dockets, manifestId, { askedByHand = false } = {}) => {
    if (!dockets) return;
    if (dockets.error) { toast.error(`The IGM number could not be written to the dockets: ${dockets.error}`, { duration: 8000 }); return; }
    if (dockets.written.length) toast.success(`IGM no ${dockets.igmNo} written to ${dockets.written.length} docket(s): ${docketNames(dockets.written)}`, { duration: 6000 });
    if (dockets.otherMawb.length) toast.error(`Not written - on another MAWB now: docket ${docketNames(dockets.otherMawb)}`, { duration: 8000 });
    if (dockets.different.length) {
      const replace = await askConfirm({
        title: 'Replace the IGM number on these dockets?',
        message: `${dockets.different.length} docket(s) of this manifest already carry another IGM number. Replace it with ${dockets.igmNo}${dockets.igmDate ? ' dated ' + dayText(dockets.igmDate) : ''}?`,
        note: dockets.different.map((docket) => `${docket.docketNo}: IGM no ${docket.igmNo}${docket.igmDate ? ' dated ' + dayText(docket.igmDate) : ''}`).join('\n'),
        okLabel: 'Replace',
        cancelLabel: 'Keep as they are',
        tone: 'warn',
      });
      if (!replace) return;
      try {
        const answer = await consolManifestApi.igmToDockets(manifestId, true);
        await tellDockets({ ...answer.dockets, different: [] }, manifestId);
      } catch (error) {
        toast.error(error.message);
      }
      return;
    }
    if (!askedByHand || dockets.written.length || dockets.otherMawb.length) return;
    if (dockets.already.length) toast.success(`The dockets already carry IGM no ${dockets.igmNo}: ${docketNames(dockets.already)}`);
    else toast.error('No line of this manifest came from an Import Air docket, so there is no docket to write.');
  };

  // the button beside the IGM boxes: for an IGM number typed by hand, or to try again
  const igmToDockets = async () => {
    const current = isDirty ? await save({ quiet: true }) : manifest;
    if (!current) return;
    setBusy('igm');
    try {
      const answer = await consolManifestApi.igmToDockets(current.id);
      await tellDockets(answer.dockets, current.id, { askedByHand: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  const downloadFiling = async (filing) => {
    try {
      const answer = await consolManifestApi.filingFile(filing.id);
      saveFile(answer.fileName, answer.content);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const readReply = async (filing, file) => {
    setBusy('reply');
    try {
      const answer = await consolManifestApi.readReply(filing.id, file.name, await file.text());
      show(answer.data);
      onSaved?.(answer.data);
      if (answer.accepted) toast.success(answer.igmNo ? `Customs took the file. IGM no ${answer.igmNo}.` : 'Customs took the file.');
      else toast.error(`Customs refused the file: ${answer.errors.length} thing(s) to put right (see Files and replies).`, { duration: 8000 });
      setBusy('');
      await tellDockets(answer.dockets, answer.data.id);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  const removeDraft = async () => {
    if (!manifest) return;
    const goAhead = await askConfirm({ title: 'Delete this draft?', message: `${manifest.manifestNo} (MAWB ${mawbText(manifest.mawbNo)}) and its lines are removed. It was never accepted by customs.`, okLabel: 'Delete', tone: 'danger' });
    if (!goAhead) return;
    try {
      await consolManifestApi.remove(manifest.id);
      toast.success(`${manifest.manifestNo} deleted`);
      onDeleted?.(manifest.id);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const toggleDelete = (houseId) => setDeleteTicks((current) => (current.includes(houseId) ? current.filter((one) => one !== houseId) : [...current, houseId]));
  const status = statusOf(manifest?.status || 'DRAFT');
  const box = (field, clean, extra = {}) => <Input value={master[field] ?? ''} disabled={isDeleted} onChange={setField(field, clean)} {...extra} />;
  // The consol agent ID follows the custom house: while the box is empty or still holds what the Port & CHA Master gave
  // for the custom house before, it takes what the master holds for the new one. An ID typed by hand is left alone.
  const changeCustomHouse = (value) => {
    const customHouse = customHouseCode(value);
    setMaster((current) => {
      const typed = String(current.consolAgentId || '').trim();
      const follows = !typed || typed === masters.agentIdOf(current.customHouse);
      return { ...current, customHouse, ...(follows && { consolAgentId: masters.agentIdOf(customHouse) }) };
    });
  };
  const putAgentId = (consolAgentId) => setMaster((current) => ({ ...current, consolAgentId }));

  // a box that offers the codes of a master while one types (code or name); what is typed is still taken as it is
  const pickBox = (field, clean, options, problem, { keepCase = false, ...extra } = {}) => (
    <ComboInput
      upper={!keepCase}
      options={options}
      value={master[field] ?? ''}
      disabled={isDeleted}
      title={masters.nameOf(master[field], options)}
      className={cn(problem && UNKNOWN_CODE)}
      onValueChange={(value) => (field === 'customHouse' ? changeCustomHouse(value) : setField(field, clean)(value))}
      {...extra}
    />
  );
  const customHouseProblem = masters.customHouseProblem(master.customHouse);
  const icegateIdProblem = masters.icegateIdProblem(master.icegateId);
  const masterAgentId = masters.agentIdOf(master.customHouse);
  const typedAgentId = String(master.consolAgentId || '').trim();
  const originProblem = masters.airportProblem(master.originPort);
  const destinationProblem = masters.airportProblem(master.destinationPort);
  const suggestedAgentId = !isDeleted && !masterAgentId && !typedAgentId ? agentIdFrom(companyPan, master.customHouse) : '';
  // the custom house is in the Port & CHA Master, but no consol agent ID is saved for it there
  const agentIdMissingInMaster = !isDeleted && !masterAgentId && masters.customHouses.some((option) => option.value === master.customHouse);
  // a plain piece of the screen, not a React hook (a name starting with "use" would read as one)
  const agentIdButton = (consolAgentId, title) => <Button size="sm" title={title} onClick={() => putAgentId(consolAgentId)}>Use</Button>;
  let agentIdNote;
  if (!isDeleted && masterAgentId && typedAgentId !== masterAgentId) {
    agentIdNote = (
      <span className="tw:inline-flex tw:flex-wrap tw:items-center tw:gap-1 tw:text-warning">
        Port & CHA Master has <b>{masterAgentId}</b> for {master.customHouse}
        {agentIdButton(masterAgentId, 'Puts the consol agent ID of the Port & CHA Master in the box')}
      </span>
    );
  } else if (agentIdMissingInMaster || suggestedAgentId) {
    agentIdNote = (
      <span className="tw:inline-flex tw:flex-wrap tw:items-center tw:gap-1">
        {agentIdMissingInMaster && <span>Not saved for {master.customHouse} in the Port & CHA Master yet.</span>}
        {suggestedAgentId && <>Company PAN + CN + {master.customHouse.slice(2)}: <b className="tw:text-foreground">{suggestedAgentId}</b>{agentIdButton(suggestedAgentId, 'Puts this in the box. Check it against the registration letter of customs.')}</>}
      </span>
    );
  }
  const canWriteDockets = Boolean(manifest) && !isDeleted && Boolean(String(master.igmNo || '').trim()) && houses.some((house) => house.docketId && house.state !== 'DELETED');

  if (busy === 'load') return <div className="tw:p-3 tw:text-entry tw:text-muted-foreground">Loading...</div>;

  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:pr-8">
        <h3 className="tw:m-0 tw:text-[15px] tw:text-foreground">{manifest ? manifest.manifestNo : 'New air consol manifest'}</h3>
        <Badge variant={status.variant}>{status.label}</Badge>
        {isDirty && <Badge variant="warning">Not saved</Badge>}
        {manifest && <span className="tw:text-[11px] tw:text-muted-foreground">by {manifest.createdBy || '-'}</span>}
      </div>

      <div className={SECTION}>
        <div className={HEADING}>
          MAWB
          {canWriteDockets && <Button className="tw:ml-auto tw:normal-case" disabled={Boolean(busy)} title="Writes the IGM number and date onto the Import Air dockets of the lines below" onClick={igmToDockets}><FileCheck /> {busy === 'igm' ? 'Writing...' : 'IGM no to dockets'}</Button>}
        </div>
        <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-4">
          <Field label="Custom house" layout="col" note={warningNote(customHouseProblem)}>
            {pickBox('customHouse', customHouseCode, masters.customHouses, customHouseProblem, { placeholder: 'INDEL4', disabled: isFiled || isDeleted })}
          </Field>
          <Field label="Consol agent ID (CARN)" layout="col" note={agentIdNote}>
            {box('consolAgentId', lettersAndDigits, { maxLength: 16, placeholder: 'AAAAA0000ACNDEL4' })}
          </Field>
          <Field label="ICEGATE ID" layout="col" note={warningNote(icegateIdProblem)}>
            {pickBox('icegateId', (value) => value.trim().slice(0, 30), masters.icegateIds, icegateIdProblem, { keepCase: true, placeholder: 'from Settings > ICEGATE profiles' })}
          </Field>
          <Field label="Shipment type" layout="col"><SelectBox value={master.shipmentType} disabled={isDeleted} onValueChange={setField('shipmentType')} options={SHIPMENT_TYPE_OPTIONS} /></Field>
          <Field label="MAWB no" layout="col" note={mawbProblem ? <span className="tw:text-destructive">{mawbProblem}</span> : undefined}>
            {box('mawbNo', (value) => value.replace(/[^\d-]/g, ''), { maxLength: 12, placeholder: '176-12345675', disabled: isFiled || isDeleted })}
          </Field>
          <Field label="MAWB date" layout="col"><DateInput value={master.mawbDate} disabled={isDeleted} onValueChange={setField('mawbDate')} /></Field>
          <Field label="Flight no" layout="col">{box('flightNo', (value) => upper(value).replace(/\s/g, ''), { maxLength: 15, placeholder: 'EK511' })}</Field>
          <Field label="Flight origin date" layout="col"><DateInput value={master.flightOriginDate} disabled={isDeleted} onValueChange={setField('flightOriginDate')} /></Field>
          <Field label="Port of origin" layout="col" note={warningNote(originProblem)}>{pickBox('originPort', portCode, masters.airports, originProblem, { placeholder: 'DXB' })}</Field>
          <Field label="Port of destination" layout="col" note={warningNote(destinationProblem)}>{pickBox('destinationPort', portCode, masters.airports, destinationProblem, { placeholder: 'DEL' })}</Field>
          <Field label="Total packages" layout="col">{box('totalPackages', wholeNumber, { inputMode: 'numeric' })}</Field>
          <Field label="Gross weight (kg)" layout="col">{box('grossWeight', weight, { inputMode: 'decimal' })}</Field>
          <Field label="Item description (30)" layout="col" className="tw:col-span-2">{box('itemDescription', upper, { maxLength: 30 })}</Field>
          <Field label="IGM no" layout="col">{box('igmNo', (value) => value.replace(/\D/g, ''), { maxLength: 7, placeholder: 'from the reply' })}</Field>
          <Field label="IGM date" layout="col"><DateInput value={master.igmDate} disabled={isDeleted} onValueChange={setField('igmDate')} /></Field>
          <Field label="Remarks (office note, not in the file)" layout="col" className="tw:col-span-2 tw:md:col-span-4">{box('remarks', undefined, { maxLength: 200 })}</Field>
        </div>
      </div>

      <div className={SECTION}>
        <div className={HEADING}>
          HAWB lines <span className="tw:font-medium tw:normal-case tw:text-muted-foreground">({totals.lines})</span>
          {!isDeleted && <Button className="tw:ml-auto tw:normal-case" disabled={busy === 'dockets'} title="The HAWBs registered under this MAWB in Freight > Import Air" onClick={fetchFromDockets}><Download /> {busy === 'dockets' ? 'Fetching...' : 'Fetch from Import Air dockets'}</Button>}
        </div>
        <HouseLines houses={houses} onChange={setHouses} readOnly={isDeleted} airports={masters.airports} airportProblem={masters.airportProblem} deleteTicks={deleteTicks} onToggleDelete={isFiled && kind === 'D' && !deleteWhole ? toggleDelete : undefined} />
        {totals.lines > 0 && (
          <div className="tw:mt-2 tw:flex tw:flex-wrap tw:gap-1.5">
            <Pill good={totals.packagesMatch}>Packages: MAWB {totals.masterPackages} / lines {totals.housePackages}</Pill>
            <Pill good={totals.weightGap <= WEIGHT_LIMIT_PERCENT}>Gross weight: MAWB {totals.masterWeight.toFixed(3)} / lines {totals.houseWeight.toFixed(3)} ({totals.weightGap.toFixed(1)}% apart, limit {WEIGHT_LIMIT_PERCENT}%)</Pill>
            {digitsOf(master.mawbNo) && <Pill good={!mawbProblem}>{mawbProblem || 'MAWB check digit correct'}</Pill>}
          </div>
        )}
      </div>

      {checks && (
        <div className={SECTION}>
          <div className={HEADING}>Checks of customs</div>
          <Findings checks={checks} />
        </div>
      )}

      {!isDeleted && (
        <div className={cn(SECTION, 'tw:flex tw:flex-wrap tw:items-center tw:gap-2')}>
          <Button variant="default" disabled={Boolean(busy)} onClick={() => save()}><Save /> {busy === 'save' ? 'Saving...' : 'Save'}</Button>
          <Button disabled={Boolean(busy)} onClick={validate}><ListChecks /> Validate</Button>
          <span className="tw:mx-1 tw:h-5 tw:w-px tw:bg-border" />
          <SelectBox className="tw:w-[170px]" value={kind} onValueChange={setKind} options={kindOptions} />
          {kind === 'D' && (
            <label className="tw:flex tw:items-center tw:gap-1 tw:text-entry">
              <Checkbox checked={deleteWhole} onCheckedChange={(ticked) => setDeleteWhole(ticked === true)} /> the whole manifest
            </label>
          )}
          <Button variant="success" disabled={Boolean(busy)} title="Saves first, then makes the .cgm file" onClick={makeFile}><FilePlus2 /> {busy === 'file' ? 'Making...' : 'Make .cgm file'}</Button>
          {manifest && !isFiled && <Button variant="destructive" className="tw:ml-auto" disabled={Boolean(busy)} onClick={removeDraft}><Trash2 /> Delete draft</Button>}
          {isFiled && kind === 'D' && !deleteWhole && <span className="tw:w-full tw:text-[11px] tw:text-muted-foreground">Tick the filed HAWB lines to delete in the last column of the grid.</span>}
          {isFiled && kind === 'A' && <span className="tw:w-full tw:text-[11px] tw:text-muted-foreground">An Amendment carries the MAWB and the filed lines marked Changed. MAWB and HAWB numbers cannot change.</span>}
          {isFiled && kind === 'S' && <span className="tw:w-full tw:text-[11px] tw:text-muted-foreground">A Supplementary file carries the lines marked Not filed.</span>}
        </div>
      )}

      {manifest && (
        <div className={SECTION}>
          <div className={HEADING}>Files and replies</div>
          <FilingsPanel filings={manifest.filings || []} busy={Boolean(busy)} onDownload={downloadFiling} onReply={readReply} />
        </div>
      )}
    </div>
  );
}
