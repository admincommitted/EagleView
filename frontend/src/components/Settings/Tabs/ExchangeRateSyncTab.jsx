import { useCallback, useEffect, useState } from 'react';
import { Coins, History, Loader2, Plus, RefreshCw, Save, X } from 'lucide-react';
import { Badge, Button, DataTable, Field, Input } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { usePermissions } from '../../../utils/permissions';
import { settingsApi } from '../settingsApi';
import { CheckboxField } from './SettingsParts/CheckboxField';
import { CornerToast, StatusBanner } from './SettingsParts/Notices';
import { SettingsCard } from './SettingsParts/SettingsCard';
import { useTimedNotice } from './SettingsParts/useTimedNotice';

// The CBIC customs exchange rates are read from ICEGATE by the server every day at the times set here, and written into
// the rate history and the Currency master (modules/settings/exchange-rate-sync).
const RIGHT = 'Exchange Rate Sync';
const TOAST_MS = 7000;
const MAX_TIMES = 4;

const dashDay = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('-');
const whenText = (iso) => {
  const date = new Date(iso || '');
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};
const rateText = (rate) => (Number(rate) < 1 ? Number(rate).toFixed(4) : Number(rate).toFixed(2));

function resultText(run) {
  if (!run.ok) return `${run.error}${run.notification ? ` - the saved ${run.notification} was used` : ''}`;
  const changes = [run.updated ? `${run.updated} updated` : '', run.created ? `${run.created} new` : ''].filter(Boolean).join(', ');
  return `CBIC ${run.notification} from ${dashDay(run.effective)}: ${changes || 'no change'}`;
}

const RUN_COLUMNS = [
  { key: 'at', header: 'When', cell: (run) => whenText(run.at) },
  { key: 'by', header: 'By' },
  { key: 'ok', header: 'Status', cell: (run) => <Badge variant={run.ok ? 'success' : 'danger'}>{run.ok ? 'DONE' : 'FAILED'}</Badge> },
  { key: 'result', header: 'Result', className: 'tw:whitespace-normal', cell: resultText },
];

const RATE_COLUMNS = [
  { key: 'code', header: 'Currency', className: 'tw:font-semibold' },
  { key: 'name', header: 'Name' },
  { key: 'importRate', header: 'Import (Rs.)', align: 'right', cell: (rate) => rateText(rate.importRate) },
  { key: 'exportRate', header: 'Export (Rs.)', align: 'right', cell: (rate) => rateText(rate.exportRate) },
];

function Warnings({ data }) {
  const { read } = data;
  return (
    <>
      {!data.jobsOn && (
        <StatusBanner tone="error">
          The background jobs of this server are off, so nothing runs by itself - not at the times below either. Remove DISABLE_JOBS=1 from the server and restart the backend.
        </StatusBanner>
      )}
      {data.jobsOn && !data.auto && <StatusBanner tone="warning">The daily reading is switched off. Rates change only with &quot;Read now&quot;.</StatusBanner>}
      {read.tooOld && (
        <StatusBanner tone="warning">
          ICEGATE was not read {read.okAt ? `since ${whenText(read.okAt)}` : 'yet'}{read.error ? ` (${read.error})` : ''}. A newer notification can be in force: press &quot;Read now&quot;.
        </StatusBanner>
      )}
    </>
  );
}

function Facts({ data }) {
  const facts = [
    ['In the Currency master', data.master ? `CBIC ${data.master.number} from ${dashDay(data.master.effective)}` : 'No CBIC rates yet'],
    ['Next notification', data.next ? `CBIC ${data.next.number} from ${dashDay(data.next.effective)}` : 'None published'],
    ['Last read from ICEGATE', whenText(data.read.okAt)],
    ['Next reading', data.nextRun ? whenText(data.nextRun) : 'Not scheduled'],
  ];
  return (
    <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:sm:grid-cols-2 tw:xl:grid-cols-4">
      {facts.map(([label, value]) => (
        <div key={label} className="tw:rounded-md tw:border tw:border-border tw:px-3 tw:py-2">
          <div className="tw:text-[11px] tw:text-muted-foreground">{label}</div>
          <div className="tw:text-entry tw:font-semibold tw:text-foreground">{value}</div>
        </div>
      ))}
    </div>
  );
}

export default function ExchangeRateSyncTab() {
  const permissions = usePermissions();
  const mayEdit = permissions.canEdit(RIGHT) && (permissions.isAdmin || permissions.restricted);
  const [data, setData] = useState(null);
  const [auto, setAuto] = useState(true);
  const [times, setTimes] = useState([]);
  const [busy, setBusy] = useState('');
  const [loadError, setLoadError] = useState('');
  const [notice, showNotice] = useTimedNotice(TOAST_MS);

  const take = (reply) => {
    setData(reply);
    setAuto(reply.auto);
    setTimes(reply.times);
  };

  const load = useCallback(async () => {
    try {
      take(await settingsApi.exchangeRateSync());
      setLoadError('');
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (id, action) => {
    setBusy(id);
    try {
      showNotice(await action());
    } catch (error) {
      showNotice(errorMessage(error), 'error');
    } finally {
      setBusy('');
    }
  };

  const save = () => run('save', async () => {
    take(await settingsApi.saveExchangeRateSync({ auto, times }));
    return 'Schedule saved';
  });

  const readNow = () => run('read', async () => {
    // what is typed in the time boxes and not saved yet stays
    const reply = await settingsApi.runExchangeRateSync();
    setData(reply);
    if (!reply.runs[0]?.ok) throw new Error(resultText(reply.runs[0] || { error: 'No answer' }));
    return resultText(reply.runs[0]);
  });

  const setTime = (index, value) => setTimes((current) => current.map((time, at) => (at === index ? value : time)));

  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <CornerToast notice={notice} />
      {loadError && <StatusBanner tone="error">Could not read the schedule: {loadError}</StatusBanner>}

      <SettingsCard icon={Coins} title="Exchange Rates from ICEGATE" className="tw:normal-case"
        description="The CBIC customs exchange rates are read every day and written into the Currency master. CBIC publishes them in the evening; they are applied at midnight of the day they come into force.">
        {data && <Warnings data={data} />}
        {data && <Facts data={data} />}
        <CheckboxField label="Read every day" checked={auto} disabled={!mayEdit || !data} onCheckedChange={setAuto} />
        <Field layout="col" label="Times (Indian time)" note="If the server is off or ICEGATE does not answer at that time, it is read as soon as possible, with a new try every 30 minutes.">
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            {times.map((time, index) => (
              <div key={index} className="tw:flex tw:items-center tw:gap-0.5">
                <Input type="time" className="tw:w-[120px]" value={time} disabled={!mayEdit || !auto} aria-label={`Time ${index + 1}`} onChange={(event) => setTime(index, event.target.value)} />
                {mayEdit && times.length > 1 && (
                  <Button variant="ghost" size="icon-sm" title="Remove this time" disabled={!auto} onClick={() => setTimes((current) => current.filter((_, at) => at !== index))}><X /></Button>
                )}
              </div>
            ))}
            {mayEdit && data && times.length < MAX_TIMES && <Button disabled={!auto} onClick={() => setTimes((current) => [...current, ''])}><Plus /> Add a time</Button>}
          </div>
        </Field>
        {mayEdit && (
          <div className="tw:flex tw:flex-wrap tw:gap-2">
            <Button variant="default" size="lg" disabled={Boolean(busy) || !data} onClick={save}>{busy === 'save' ? <Loader2 className="tw:animate-spin" /> : <Save />} Save</Button>
            <Button size="lg" disabled={Boolean(busy) || !data} onClick={readNow}>{busy === 'read' ? <Loader2 className="tw:animate-spin" /> : <RefreshCw />} Read now</Button>
          </div>
        )}
      </SettingsCard>

      <SettingsCard icon={History} title="Last Readings" className="tw:normal-case">
        <DataTable columns={RUN_COLUMNS} rows={data?.runs || []} stickyHeader={false} emptyText={data ? 'Not read yet' : 'Loading...'} />
      </SettingsCard>

      <SettingsCard icon={Coins} title="Rates in the Currency Master Now" className="tw:normal-case">
        <DataTable columns={RATE_COLUMNS} rows={data?.rates || []} stickyHeader={false} emptyText={data ? 'No CBIC rates yet' : 'Loading...'} />
      </SettingsCard>
    </div>
  );
}
