import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ClipboardCheck, Mail, MinusCircle, PackageOpen, PlusCircle } from 'lucide-react';
import { Button, Field, SelectBox, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { canCreate, canDelete, canEdit } from '@/utils/permissions';
import PageHeader from './PurchaseParts/PageHeader';
import { useBranchNames } from './PurchaseParts/AssetMoreDialogs';
import SlipDialog from './ConsumableParts/SlipDialog';
import { ItemDialog, LowStockMailDialog } from './ConsumableParts/ConsumableDialogs';
import { ConsumptionTab, ItemsTab, LedgerTab, RegisterTab, StockTab } from './ConsumableParts/ConsumableTabs';
import { RIGHTS_KEY, consumableApi } from './ConsumableParts/consumableApi';

const TABS = [
  { value: 'STOCK', label: 'Stock' },
  { value: 'REGISTER', label: 'Entries' },
  { value: 'LEDGER', label: 'Item Ledger' },
  { value: 'CONSUMPTION', label: 'Consumption' },
  { value: 'ITEMS', label: 'Items' },
];

const SLIP_BUTTONS = [
  { mode: 'in', label: 'Stock In', icon: PlusCircle, tone: 'tw:text-success' },
  { mode: 'issue', label: 'Issue', icon: MinusCircle, tone: 'tw:text-warning' },
  { mode: 'transfer', label: 'Transfer', icon: ArrowLeftRight, tone: 'tw:text-primary' },
  { mode: 'adjust', label: 'Physical Count', icon: ClipboardCheck, tone: 'tw:text-primary' },
];

/**
 * Consumable Stock (paper, toner, pantry, cleaning ...) of every branch: what is in stock, what came in, what was
 * issued to whom, moves between branches and counts. Entries need the Create right of "Consumable Stock" in User
 * Management; deleting a slip or an item needs Delete.
 */
export default function ConsumableStock() {
  const activeBranch = useWorkspaceStore((state) => state.activeBranch);
  const topBranch = activeBranch && !activeBranch.isAll ? activeBranch.branchName : '';
  const branchNames = useBranchNames();
  const [branch, setBranch] = useState('ALL');
  const [activeTab, setActiveTab] = useState('STOCK');
  const [items, setItems] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const rights = { create: canCreate(RIGHTS_KEY), edit: canEdit(RIGHTS_KEY), delete: canDelete(RIGHTS_KEY) };

  const loadItems = () => consumableApi.items().then(setItems).catch(() => {});
  useEffect(() => { loadItems(); }, []);
  const saved = () => { setDialog(null); loadItems(); setRefreshKey((key) => key + 1); };
  const branchOptions = useMemo(() => [{ value: 'ALL', label: 'All branches' }, ...branchNames.map((row) => ({ value: row.name, label: row.name }))], [branchNames]);
  const slipBranch = branch !== 'ALL' ? branch : topBranch;

  return (
    <div className="tw:flex tw:min-h-screen tw:flex-col tw:gap-4 tw:bg-page tw:p-3 tw:md:p-5">
      <PageHeader icon={PackageOpen} title="Consumable Stock" subtitle="Paper, toner, pantry and other items kept by count, branch wise" />

      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3">
        <Field label="Branch" layout="col"><SelectBox className="tw:w-48" options={branchOptions} value={branch} onValueChange={(value) => setBranch(value || 'ALL')} /></Field>
        <div className="tw:ml-auto tw:flex tw:flex-wrap tw:gap-2">
          {rights.create && SLIP_BUTTONS.map(({ mode, label, icon: Icon, tone }) => (
            <Button key={mode} onClick={() => setDialog({ kind: 'slip', mode })}><Icon className={tone} /> {label}</Button>
          ))}
          {rights.edit && <Button onClick={() => setDialog({ kind: 'mail' })}><Mail className="tw:text-primary" /> Low Stock Mail</Button>}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="tw:flex-wrap">
          {TABS.map((entry) => <TabsTrigger key={entry.value} value={entry.value} className="tw:font-bold">{entry.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      {activeTab === 'STOCK' && <StockTab branch={branch} refreshKey={refreshKey} />}
      {activeTab === 'REGISTER' && <RegisterTab branch={branch} refreshKey={refreshKey} mayDelete={rights.delete} />}
      {activeTab === 'LEDGER' && <LedgerTab branch={branch} items={items} refreshKey={refreshKey} />}
      {activeTab === 'CONSUMPTION' && <ConsumptionTab branch={branch} refreshKey={refreshKey} />}
      {activeTab === 'ITEMS' && <ItemsTab items={items} rights={rights} onEdit={(item) => setDialog({ kind: 'item', item })} onChanged={saved} />}

      {dialog && dialog.kind === 'slip' && <SlipDialog mode={dialog.mode} items={items} defaultBranch={slipBranch} onClose={() => setDialog(null)} onSaved={saved} />}
      {dialog && dialog.kind === 'item' && <ItemDialog item={dialog.item} onClose={() => setDialog(null)} onSaved={saved} />}
      {dialog && dialog.kind === 'mail' && <LowStockMailDialog onClose={() => setDialog(null)} />}
    </div>
  );
}
