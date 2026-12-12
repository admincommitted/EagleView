// One SCMTR CSN (Cargo Summary Notification): the vessel call, its master BLs and the house BLs under them, what the
// checks of customs say, and the JSON files made from it. Save keeps a draft even when it is incomplete; a file is
// made only when the checks pass. After customs has taken the CSN, changes go as an Amendment: BLs added, changed
// or ticked for deletion since.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Eye, FileCheck, FilePlus2, ListChecks, Plus, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import askConfirm from '@/components/common/askConfirm';
import { downloadBlob } from '@/lib/download';
import { cn } from '@/lib/utils';
import { Badge, Button, Checkbox, ComboInput, DataTable, DateInput, Field, Input, SelectBox } from '@/components/ui';
import FilingsPanel from '../ConsolManifest/FilingsPanel';
import useManifestMasters from '../ConsolManifest/useManifestMasters';
import BlEditor from './BlEditor';
import SendToIcegateModal from './SendToIcegateModal';
import { csnApi } from './csnApi';
import {
  BL_STATE, blForScreen, dayText, DIRECTION_OPTIONS, EMPTY_JOB, FILE_KIND, statusOf, SUBMITTER_TYPE_OPTIONS, toForm, toPayload, totalsOf,
  TRANSPORT_MEANS_OPTIONS,
} from './csnConfig';

const code = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
const upper = (value) => value.toUpperCase();
const digits = (value) => value.replace(/\D/g, '');
const snapshotOf = (header, masters) => JSON.stringify(toPayload(header, masters));
const warningNote = (text) => (text ? <span className="tw:text-warning">{text}</span> : undefined);
const UNKNOWN_CODE = 'tw:[&_input]:border-warning';

const SECTION = 'tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5';
const HEADING = 'tw:mb-2 tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-entry tw:font-extrabold tw:uppercase';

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
  if (!errors.length && !warnings.length) return <div className="tw:text-entry tw:font-semibold tw:text-success">The checks find nothing wrong. The file can be made.</div>;
  return (
    <div className="tw:flex tw:flex-col tw:gap-0.5 tw:text-entry">
      {errors.map((error, index) => <div key={'e' + index} className="tw:text-destructive">{error.code ? `[${error.code}] ` : ''}{error.message}</div>)}
      {warnings.map((warning, index) => <div key={'w' + index} className="tw:text-warning">{warning.code ? `[${warning.code}] ` : ''}{warning.message} (the file can still be made)</div>)}
    </div>
  );
}

// what customs knows about a BL, in one badge
function stateBadge(bl) {
  if (bl.toDelete) return <Badge variant="danger">To delete</Badge>;
  if (bl.needsAmend) return <Badge variant="info">Changed</Badge>;
  const state = BL_STATE[bl.state] || BL_STATE.NEW;
  return <Badge variant={state.variant}>{state.label}</Badge>;
}

export default function CsnForm({ id, onSaved, onDeleted, onDirtyChange }) {
  const [job, setJob] = useState(null); // as the server has it; null for a new one
  const [header, setHeader] = useState(EMPTY_JOB);
  const [masters, setMasters] = useState([]);
  const [saved, setSaved] = useState(snapshotOf(EMPTY_JOB, []));
  const [checks, setChecks] = useState(null);
  const [busy, setBusy] = useState('');
  const [companyPan, setCompanyPan] = useState('');
  const [selectedKey, setSelectedKey] = useState(null); // the master BL whose houses are shown
  const [editing, setEditing] = useState(null); // { bl, masterKey, isNew } while the BL window is open
  const [mblToFetch, setMblToFetch] = useState('');
  const [sending, setSending] = useState(null); // the file whose "Send to ICEGATE" window is open
  const lists = useManifestMasters();
  // the CSN that is on screen: a save hands its new id to the page, and that must not load it a second time
  const shownId = useRef(null);

  const show = useCallback((loaded, pan) => {
    const form = toForm(loaded, pan);
    shownId.current = loaded && loaded.id ? loaded.id : 'new';
    setJob(loaded && loaded.id ? loaded : null);
    setHeader(form.header);
    setMasters(form.masters);
    setSaved(snapshotOf(form.header, form.masters));
    setChecks(loaded && loaded.id ? loaded.checks : null);
    setSelectedKey((current) => (form.masters.some((master) => master.rowKey === current) ? current : form.masters[0]?.rowKey || null));
  }, []);

  useEffect(() => {
    if (String(shownId.current) === String(id)) return undefined;
    let isCurrent = true;
    const load = async () => {
      setBusy('load');
      try {
        const answer = id === 'new' ? await csnApi.defaults() : await csnApi.get(id);
        if (!isCurrent) return;
        setCompanyPan(answer.companyPan || '');
        show(id === 'new' ? { ...EMPTY_JOB, ...answer.data, masters: [] } : answer.data, answer.companyPan || '');
      } catch (error) {
        toast.error(error.message);
      } finally {
        if (isCurrent) setBusy('');
      }
    };
    load();
    return () => { isCurrent = false; };
  }, [id, show]);

  const isFiled = Boolean(job?.filed);
  const isDirty = snapshotOf(header, masters) !== saved;
  useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);
  const selected = masters.find((master) => master.rowKey === selectedKey) || null;
  const totals = useMemo(() => totalsOf(selected), [selected]);
  const waitingFiling = (job?.filings || []).find((filing) => filing.result === 'WAITING');
  const kind = isFiled ? 'A' : 'F';
  // sea ports and ICDs first here: a CSN is a sea message
  const customHouses = useMemo(() => [...lists.customHouses].sort((one, other) => Number(one.isAir) - Number(other.isAir)), [lists.customHouses]);

  const setField = (field, clean) => (event) => {
    const value = typeof event === 'string' ? event : event.target.value;
    setHeader((current) => ({ ...current, [field]: clean ? clean(value) : value }));
  };
  const box = (field, clean, extra = {}) => <Input value={header[field] ?? ''} onChange={setField(field, clean)} {...extra} />;
  const customHouseProblem = lists.customHouseProblem(header.customHouse);
  const icegateIdProblem = lists.icegateIdProblem(header.icegateId);

  // ---- the BLs ----
  const blDefaults = (level) => ({ level, direction: header.direction, consolidatorPan: companyPan });
  const addMaster = () => setEditing({ bl: blForScreen({}, blDefaults('M')), masterKey: null, isNew: true });
  const addHouse = () => selected && setEditing({ bl: blForScreen({}, blDefaults('H')), masterKey: selected.rowKey, isNew: true });
  const editBl = (bl, masterKey) => setEditing({ bl, masterKey, isNew: false });

  const keepBl = (draft) => {
    const { masterKey, isNew } = editing;
    setMasters((current) => {
      if (draft.level === 'M') return isNew ? [...current, { ...draft, houses: [] }] : current.map((master) => (master.rowKey === draft.rowKey ? { ...draft, houses: master.houses } : master));
      return current.map((master) => {
        if (master.rowKey !== masterKey) return master;
        return { ...master, houses: isNew ? [...master.houses, draft] : master.houses.map((house) => (house.rowKey === draft.rowKey ? draft : house)) };
      });
    });
    if (draft.level === 'M' && isNew) setSelectedKey(draft.rowKey);
    setEditing(null);
  };

  // a BL customs never had is simply taken off; one it has is ticked for deletion and goes with the next amendment
  const changeBl = (rowKey, masterKey, change) => setMasters((current) => current
    .map((master) => (masterKey ? (master.rowKey === masterKey ? { ...master, houses: change(master.houses) } : master) : master))
    .flatMap((master) => (masterKey ? [master] : change([master]))));
  const removeBl = (bl, masterKey) => changeBl(bl.rowKey, masterKey, (rows) => rows.filter((row) => row.rowKey !== bl.rowKey));
  const toggleDelete = (bl, masterKey) => changeBl(bl.rowKey, masterKey, (rows) => rows.map((row) => (row.rowKey === bl.rowKey ? { ...row, toDelete: !row.toDelete } : row)));

  const fetchFromDockets = async () => {
    const mblNo = code(mblToFetch || selected?.blNo || '');
    if (!mblNo) { toast.error('Give the master BL number first'); return; }
    setBusy('dockets');
    try {
      const answer = await csnApi.blsFromDockets(mblNo, header.direction);
      if (!answer.docketCount) { toast.error(`No ${header.direction === 'EXPORT' ? 'Export' : 'Import'} Sea docket has master BL ${mblNo}`); return; }
      const fetchedHouses = answer.houses.map((house) => blForScreen(house, blDefaults('H')));
      const existing = masters.find((master) => master.blNo === mblNo);
      let added = fetchedHouses.length;
      if (existing) {
        const here = new Set(existing.houses.map((house) => house.blNo));
        const fresh = fetchedHouses.filter((house) => !here.has(house.blNo));
        added = fresh.length;
        setMasters((current) => current.map((master) => (master.rowKey === existing.rowKey ? { ...master, houses: [...master.houses, ...fresh] } : master)));
        setSelectedKey(existing.rowKey);
      } else {
        const master = { ...blForScreen(answer.master, blDefaults('M')), houses: fetchedHouses };
        setMasters((current) => [...current, master]);
        setSelectedKey(master.rowKey);
      }
      // boxes of the vessel that are still empty take what the dockets say
      setHeader((current) => {
        const next = { ...current };
        for (const [field, value] of Object.entries(answer.vessel || {})) if (!String(next[field] || '').trim() && value) next[field] = value;
        return next;
      });
      setMblToFetch('');
      toast.success(`${added} house BL(s) added from ${answer.docketCount} docket(s)`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  // ---- save, check, file, reply ----
  // returns the saved CSN, or null when the save did not go through (the message is shown)
  const save = async ({ quiet = false } = {}) => {
    setBusy('save');
    try {
      const payload = toPayload(header, masters);
      const answer = job ? await csnApi.update(job.id, payload) : await csnApi.create(payload);
      show(answer.data, companyPan);
      onSaved?.(answer.data);
      if (!quiet) toast.success(`${answer.data.jobNo} saved`);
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
      const answer = await csnApi.check(toPayload(header, masters, { filed: isFiled }));
      setChecks(answer.checks);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  const saveFile = (fileName, content) => downloadBlob(new Blob([content], { type: 'application/json' }), fileName);

  const makeFile = async () => {
    // the file is made from what is saved, so what is on screen is saved first
    const current = isDirty || !job ? await save({ quiet: true }) : job;
    if (!current) return;
    setBusy('file');
    try {
      const answer = await csnApi.makeFile(current.id, current.filed ? 'A' : 'F');
      show(answer.data, companyPan);
      onSaved?.(answer.data);
      saveFile(answer.filing.fileName, answer.filing.content);
      toast.success(`${answer.filing.fileName} made. Send it with "Send to ICEGATE" below, or sign the downloaded file and upload it on ICEGATE by hand.`, { duration: 8000 });
    } catch (error) {
      if (error.data?.checks) setChecks(error.data.checks);
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  const downloadFiling = async (filing) => {
    try {
      const answer = await csnApi.filingFile(filing.id);
      saveFile(answer.fileName, answer.content);
    } catch (error) {
      toast.error(error.message);
    }
  };

  // what an answer of customs means, said the same way whether it was picked as a file or fetched from ICEGATE
  const tellAnswer = (answer) => {
    if (answer.accepted === true) toast.success(`Customs took the file. CSN no ${answer.csnNo || header.csnNo || '-'}.`);
    else if (answer.replyKind === 'ICEGATE') toast.error(`ICEGATE turned the file away before customs saw it: ${answer.message}`, { duration: 12000 });
    else if (answer.accepted === false) toast.error(`Customs refused the file: ${answer.errors.length} thing(s) to put right (see Files and replies).`, { duration: 8000 });
    else toast.error('The reply is kept, but it names neither an error nor a CSN number, so nothing was changed. If customs took the file, type the CSN no and date above and press "Mark as accepted".', { duration: 12000 });
  };

  const readReply = async (filing, file) => {
    setBusy('reply');
    try {
      const answer = await csnApi.readReply(filing.id, file.name, await file.text());
      show(answer.data, companyPan);
      onSaved?.(answer.data);
      tellAnswer(answer);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  // ---- straight to ICEGATE ----
  const openSend = (filing) => {
    // the file was made from what was saved then: unsaved changes are not in it
    if (isDirty) { toast.error('There are unsaved changes, and they are not in this file. Save and make the file again, then send that one.', { duration: 8000 }); return; }
    setSending(filing);
  };

  const sendToIcegate = async (pin) => {
    setBusy('send');
    try {
      const answer = await csnApi.sendFiling(sending.id, pin);
      show(answer.data, companyPan);
      onSaved?.(answer.data);
      setSending(null);
      toast.success(`ICEGATE took the file (unique id ${answer.uniqueId || '-'}). Ask for the reply of customs with "Get reply" in a few minutes.`, { duration: 10000 });
      if (answer.warning) toast.error(answer.warning, { duration: 12000 });
    } catch (error) {
      toast.error(error.message, { duration: 12000 });
    } finally {
      setBusy('');
    }
  };

  const downloadSigned = async (pin) => {
    setBusy('sign');
    try {
      const answer = await csnApi.signFiling(sending.id, pin);
      saveFile(answer.fileName, answer.content);
      toast.success(`Signed by ${answer.signedBy || 'the token'} and downloaded. Nothing was sent to ICEGATE.`, { duration: 8000 });
      if (answer.warning) toast.error(answer.warning, { duration: 12000 });
    } catch (error) {
      toast.error(error.message, { duration: 12000 });
    } finally {
      setBusy('');
    }
  };

  const fetchReply = async (filing) => {
    setBusy('reply');
    try {
      const answer = await csnApi.fetchReply(filing.id);
      show(answer.data, companyPan);
      onSaved?.(answer.data);
      if (answer.pending) toast(`ICEGATE: ${answer.message}. Ask again in a few minutes.`, { duration: 8000 });
      else tellAnswer(answer);
    } catch (error) {
      toast.error(error.message, { duration: 12000 });
    } finally {
      setBusy('');
    }
  };

  // customs took the file, told on the ICEGATE screen or in a reply this screen could not make out
  const markAccepted = async () => {
    if (!/^\d{1,7}$/.test(header.csnNo) || !header.csnDate) { toast.error('Type the CSN no and CSN date customs gave first'); return; }
    const goAhead = await askConfirm({ title: 'Mark the file as accepted?', message: `${waitingFiling.fileName} counts as taken by customs under CSN no ${header.csnNo} dated ${dayText(header.csnDate)}. Its BLs become filed.`, okLabel: 'Mark as accepted', tone: 'warn' });
    if (!goAhead) return;
    const current = isDirty ? await save({ quiet: true }) : job;
    if (!current) return;
    setBusy('accept');
    try {
      const answer = await csnApi.markAccepted(current.id, header.csnNo, header.csnDate);
      show(answer.data, companyPan);
      onSaved?.(answer.data);
      toast.success(`${answer.data.jobNo} is accepted under CSN no ${answer.data.csnNo}`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  };

  const removeDraft = async () => {
    if (!job) return;
    const goAhead = await askConfirm({ title: 'Delete this draft?', message: `${job.jobNo} with its BLs and files is removed. Customs never accepted it.`, okLabel: 'Delete', tone: 'danger' });
    if (!goAhead) return;
    try {
      await csnApi.remove(job.id);
      toast.success(`${job.jobNo} deleted`);
      onDeleted?.(job.id);
    } catch (error) {
      toast.error(error.message);
    }
  };

  // ---- the two tables ----
  const blColumns = (masterKey) => [
    { key: 'lineNo', header: '#', width: 30, align: 'center', cell: (bl, index) => bl.lineNo || index + 1 },
    { key: 'blNo', header: masterKey ? 'House BL' : 'Master BL', className: 'tw:font-bold', cell: (bl) => bl.blNo || '(no number)' },
    { key: 'blDate', header: 'Date', width: 84, cell: (bl) => dayText(bl.blDate) || '-' },
    { key: 'cargo', header: 'Cargo', width: 70, cell: (bl) => [bl.typOfCrgo, bl.crgoMvmt].filter(Boolean).join(' / ') || '-' },
    { key: 'packages', header: 'Pkgs', width: 60, align: 'right', cell: (bl) => bl.packages || '-' },
    { key: 'grossWeight', header: 'Gross wt', width: 84, align: 'right', cell: (bl) => (bl.grossWeight === '' ? '-' : Number(bl.grossWeight).toFixed(3)) },
    ...(masterKey
      ? [{ key: 'docketNo', header: 'Docket', width: 100, cell: (bl) => <span className="tw:text-muted-foreground">{bl.docketNo || 'typed by hand'}</span> }]
      : [{ key: 'houses', header: 'Houses', width: 60, align: 'right', cell: (bl) => (bl.houses || []).filter((house) => house.state !== 'DELETED').length }]),
    { key: 'cin', header: 'CIN', width: 150, cell: (bl) => bl.cin || '-' },
    { key: 'state', header: 'Customs', width: 84, align: 'center', cell: stateBadge },
    {
      key: 'act',
      header: '',
      width: 150,
      align: 'right',
      cell: (bl) => (
        <span className="tw:inline-flex tw:items-center tw:gap-1.5" onClick={(event) => event.stopPropagation()}>
          <Button size="sm" aria-label={`Open BL ${bl.blNo}`} onClick={() => editBl(bl, masterKey)}><Eye /> Open</Button>
          {bl.state === 'NEW' && <Button variant="ghost" size="icon-sm" className="tw:text-destructive" title="Remove this BL" aria-label={`Remove BL ${bl.blNo}`} onClick={() => removeBl(bl, masterKey)}><Trash2 /></Button>}
          {bl.state === 'FILED' && (
            <label className="tw:flex tw:items-center tw:gap-1 tw:text-[11px]" title="Customs has this BL: tick it to delete it with the next amendment">
              <Checkbox aria-label={`Delete BL ${bl.blNo} in the next amendment`} checked={Boolean(bl.toDelete)} onCheckedChange={() => toggleDelete(bl, masterKey)} /> delete
            </label>
          )}
        </span>
      ),
    },
  ];
  const rowClass = (bl) => cn(bl.state === 'DELETED' && 'tw:opacity-50');
  const status = statusOf(job?.status || 'DRAFT');

  if (busy === 'load') return <div className="tw:p-3 tw:text-entry tw:text-muted-foreground">Loading...</div>;

  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:pr-8">
        <h3 className="tw:m-0 tw:text-[15px] tw:text-foreground">{job ? job.jobNo : 'New CSN'}</h3>
        <Badge variant={status.variant}>{status.label}</Badge>
        {isDirty && <Badge variant="warning">Not saved</Badge>}
        {job && <span className="tw:text-[11px] tw:text-muted-foreground">by {job.createdBy || '-'}</span>}
      </div>

      <div className={SECTION}>
        <div className={HEADING}>Vessel call and submitter</div>
        <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:md:grid-cols-4">
          <Field label="Cargo is" layout="col"><SelectBox value={header.direction} disabled={isFiled} onValueChange={setField('direction')} options={DIRECTION_OPTIONS} /></Field>
          <Field label="Custom house (port of reporting)" layout="col" note={warningNote(customHouseProblem)}>
            <ComboInput upper options={customHouses} value={header.customHouse} disabled={isFiled} placeholder="INNSA1" title={lists.nameOf(header.customHouse, customHouses)}
              className={cn(customHouseProblem && UNKNOWN_CODE)} onValueChange={(value) => setField('customHouse', (text) => code(text).slice(0, 6))(value)} />
          </Field>
          <Field label="ICEGATE ID" layout="col" note={warningNote(icegateIdProblem)}>
            <ComboInput options={lists.icegateIds} value={header.icegateId} placeholder="from Settings > ICEGATE profiles" className={cn(icegateIdProblem && UNKNOWN_CODE)}
              onValueChange={(value) => setField('icegateId', (text) => text.trim().slice(0, 30))(value)} />
          </Field>
          <Field label="Submitter type" layout="col"><SelectBox value={header.submitterType} onValueChange={setField('submitterType')} options={SUBMITTER_TYPE_OPTIONS} /></Field>
          <Field label="Submitter code (SCMTR registration)" layout="col">{box('submitterCode', code, { maxLength: 15 })}</Field>
          <Field label="Authorised person PAN" layout="col">{box('authPan', code, { maxLength: 10 })}</Field>
          <Field label="Vessel name (office note)" layout="col">{box('vesselName', upper, { maxLength: 60 })}</Field>
          <Field label="Vessel IMO no" layout="col">{box('vesselImo', code, { maxLength: 25 })}</Field>
          <Field label="Vessel is" layout="col"><SelectBox value={header.transportMeansType} onValueChange={setField('transportMeansType')} options={TRANSPORT_MEANS_OPTIONS} /></Field>
          <Field label="Voyage no (office note)" layout="col">{box('voyageNo', (value) => upper(value).replace(/\s/g, ''), { maxLength: 10 })}</Field>
          <Field label="Vessel call no (VCN)" layout="col">{box('conveyanceRef', code, { maxLength: 35 })}</Field>
          <Field label="CSN no" layout="col">{box('csnNo', digits, { maxLength: 7, placeholder: 'from the reply' })}</Field>
          <Field label="CSN date" layout="col"><DateInput value={header.csnDate} onValueChange={setField('csnDate')} /></Field>
          <Field label="Remarks (office note, not in the file)" layout="col" className="tw:col-span-2 tw:md:col-span-4">{box('remarks', undefined, { maxLength: 200 })}</Field>
        </div>
      </div>

      <div className={SECTION}>
        <div className={HEADING}>
          Master BLs <span className="tw:font-medium tw:normal-case tw:text-muted-foreground">({masters.filter((master) => master.state !== 'DELETED').length})</span>
          <span className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:gap-1.5 tw:normal-case">
            <Input aria-label="Master BL no to fetch" className="tw:w-[170px]" placeholder="Master BL no" value={mblToFetch} onChange={(event) => setMblToFetch(code(event.target.value))} />
            <Button disabled={busy === 'dockets'} title="The house BLs registered under this master BL in Freight > Import Sea / Export Sea" onClick={fetchFromDockets}><Download /> {busy === 'dockets' ? 'Fetching...' : 'Fetch from sea dockets'}</Button>
            <Button onClick={addMaster}><Plus /> Add master BL</Button>
          </span>
        </div>
        <DataTable columns={blColumns(null)} rows={masters} rowKey="rowKey" selectedKey={selectedKey} onRowClick={(master) => setSelectedKey(master.rowKey)} rowClassName={rowClass}
          stickyHeader={false} mobileCards={false} containerClassName="tw:rounded-md tw:border tw:border-border"
          emptyText="No master BL yet. Type its number and fetch its house BLs from the sea dockets, or add it by hand." />
      </div>

      {selected && (
        <div className={SECTION}>
          <div className={HEADING}>
            House BLs of {selected.blNo || 'the new master BL'} <span className="tw:font-medium tw:normal-case tw:text-muted-foreground">({totals.houseCount})</span>
            {selected.state !== 'DELETED' && <Button className="tw:ml-auto tw:normal-case" onClick={addHouse}><Plus /> Add house BL</Button>}
          </div>
          <DataTable columns={blColumns(selected.rowKey)} rows={selected.houses} rowKey="rowKey" rowClassName={rowClass} stickyHeader={false} mobileCards={false}
            containerClassName="tw:rounded-md tw:border tw:border-border" emptyText="No house BL under this master BL yet." />
          {totals.houseCount > 0 && (
            <div className="tw:mt-2 tw:flex tw:flex-wrap tw:gap-1.5">
              <Pill good={totals.packagesMatch}>Packages: master BL {totals.masterPackages} / house BLs {totals.housePackages}</Pill>
            </div>
          )}
        </div>
      )}

      {checks && (
        <div className={SECTION}>
          <div className={HEADING}>Checks before filing</div>
          <Findings checks={checks} />
        </div>
      )}

      <div className={cn(SECTION, 'tw:flex tw:flex-wrap tw:items-center tw:gap-2')}>
        <Button variant="default" disabled={Boolean(busy)} onClick={() => save()}><Save /> {busy === 'save' ? 'Saving...' : 'Save'}</Button>
        <Button disabled={Boolean(busy)} onClick={validate}><ListChecks /> Validate</Button>
        <span className="tw:mx-1 tw:h-5 tw:w-px tw:bg-border" />
        <Button variant="success" disabled={Boolean(busy)} title="Saves first, then makes the JSON file" onClick={makeFile}><FilePlus2 /> {busy === 'file' ? 'Making...' : `Make CSN file (${FILE_KIND[kind]})`}</Button>
        {waitingFiling && <Button disabled={Boolean(busy)} title="Customs took the file and gave a CSN number: type it above, then press this" onClick={markAccepted}><FileCheck /> Mark as accepted</Button>}
        {job && !isFiled && <Button variant="destructive" className="tw:ml-auto" disabled={Boolean(busy)} onClick={removeDraft}><Trash2 /> Delete draft</Button>}
        {isFiled && <span className="tw:w-full tw:text-[11px] tw:text-muted-foreground">Customs has this CSN. An Amendment carries the BLs marked Not filed (added), Changed, and To delete.</span>}
      </div>

      {job && (
        <div className={SECTION}>
          <div className={HEADING}>Files and replies</div>
          <FilingsPanel filings={job.filings || []} busy={Boolean(busy)} onDownload={downloadFiling} onReply={readReply} onSend={openSend} onFetchReply={fetchReply} fileLabel=".json" accept=".json,.txt" kindNames={FILE_KIND} />
        </div>
      )}

      {sending && <SendToIcegateModal filing={sending} busy={busy} onSend={sendToIcegate} onSignOnly={downloadSigned} onClose={() => setSending(null)} />}
      {editing && <BlEditor bl={editing.bl} readOnly={editing.bl.state === 'DELETED'} onSave={keepBl} onClose={() => setEditing(null)} />}
    </div>
  );
}
