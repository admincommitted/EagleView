import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LifeBuoy, Plus } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, Field, SelectBox, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { useWorkspaceStore } from '@/store/workspaceStore';
import PageHeader from './PurchaseParts/PageHeader';
import { useBranchNames } from './PurchaseParts/AssetMoreDialogs';
import CategorySetup from './HelpDeskParts/CategorySetup';
import MyAssets from './HelpDeskParts/MyAssets';
import NewTicketDialog from './HelpDeskParts/NewTicketDialog';
import TicketDialog from './HelpDeskParts/TicketDialog';
import TicketList from './HelpDeskParts/TicketList';
import { helpdeskApi } from './HelpDeskParts/helpdeskApi';

/**
 * Help Desk: tickets for IT and administrative work. Every user raises tickets and follows his own (My Tickets);
 * the people named on a category work on its tickets (Ticket Desk); the incharge sees all of them and keeps the
 * categories. A bell alert opens its ticket through /helpdesk?ticket=<id>.
 */
export default function HelpDesk() {
  const activeBranch = useWorkspaceStore((state) => state.activeBranch);
  const topBranch = activeBranch && !activeBranch.isAll ? activeBranch.branchName : '';
  const branchNames = useBranchNames();
  const [searchParams, setSearchParams] = useSearchParams();
  const [me, setMe] = useState(null);
  const [activeTab, setActiveTab] = useState('mine');
  const [branch, setBranch] = useState('ALL');
  // false, true (a plain new ticket) or the asset the new ticket is about
  const [creating, setCreating] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const openId = searchParams.get('ticket');

  const loadMe = () => helpdeskApi.me().then((reply) => { setMe(reply); return reply; }).catch((error) => toast.error(errorMessage(error) || 'Could not open the Help Desk'));
  // the desk opens on its own tab: that is where its work is
  useEffect(() => { loadMe().then((reply) => { if (reply && reply.onDesk) setActiveTab('desk'); }); }, []);

  const tabs = useMemo(() => [
    { value: 'mine', label: 'My Tickets' },
    { value: 'assets', label: 'My Assets' },
    ...(me && me.onDesk ? [{ value: 'desk', label: 'Ticket Desk' }] : []),
    ...(me && me.seesAll ? [{ value: 'all', label: 'All Tickets' }] : []),
    ...(me && me.incharge ? [{ value: 'setup', label: 'Categories & Settings' }] : []),
  ], [me]);
  const branchOptions = useMemo(() => [{ value: 'ALL', label: 'All branches' }, ...branchNames.map((row) => ({ value: row.name, label: row.name }))], [branchNames]);

  const openTicket = (id) => setSearchParams(id ? { ticket: String(id) } : {}, { replace: true });
  const changed = () => setRefreshKey((key) => key + 1);

  return (
    <div className="tw:flex tw:min-h-screen tw:flex-col tw:gap-4 tw:bg-page tw:p-3 tw:md:p-5">
      <PageHeader icon={LifeBuoy} title="Help Desk" subtitle="Tickets for IT and administrative work - raise one, follow it, resolve it"
        actions={<Button variant="default" size="lg" disabled={!me} onClick={() => setCreating(true)}><Plus /> New Ticket</Button>} />

      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="tw:flex-wrap">
            {tabs.map((entry) => <TabsTrigger key={entry.value} value={entry.value} className="tw:font-bold">{entry.label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        {(activeTab === 'desk' || activeTab === 'all') && (
          <Field label="Branch" layout="col" className="tw:ml-auto"><SelectBox className="tw:w-48" options={branchOptions} value={branch} onValueChange={(value) => setBranch(value || 'ALL')} /></Field>
        )}
      </div>

      {!me && <p className="tw:m-0 tw:py-10 tw:text-center tw:text-muted-foreground">Opening the Help Desk...</p>}
      {me && !['setup', 'assets'].includes(activeTab) && <TicketList key={activeTab} scope={activeTab} branch={branch} refreshKey={refreshKey} onOpen={openTicket} />}
      {me && activeTab === 'assets' && <MyAssets userName={me.name} refreshKey={refreshKey} onRaise={(asset) => setCreating(asset)} />}
      {me && activeTab === 'setup' && <CategorySetup categories={me.categories} mailOn={me.mailOn} whatsappOn={me.whatsappOn} autoCloseDays={me.autoCloseDays} slaHours={me.slaHours} onChanged={loadMe} />}

      {creating && me && (
        <NewTicketDialog categories={me.categories} defaultBranch={topBranch || me.branch} presetAsset={creating === true ? null : creating} onClose={() => setCreating(false)}
          onSaved={(ticket) => { setCreating(false); setActiveTab('mine'); changed(); openTicket(ticket.id); }} />
      )}
      {openId && me && <TicketDialog key={openId} ticketId={openId} categories={me.categories} onClose={() => openTicket(null)} onChanged={changed} />}
    </div>
  );
}
