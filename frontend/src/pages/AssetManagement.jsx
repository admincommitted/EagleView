import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, FileText, Mail, MapPin, Package, PackageOpen, Plus, QrCode, RotateCcw, Search, Undo2, Upload, UserPlus, Wrench } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, DateInput, Field, Input, SelectBox, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { purchaseApi } from './PurchaseParts/purchaseApi';
import AssetDialog from './PurchaseParts/AssetDialogs';
import AssetEmployeeTab from './PurchaseParts/AssetEmployeeTab';
import AssetHistoryTab from './PurchaseParts/AssetHistoryTab';
import AssetRepairsTab from './PurchaseParts/AssetRepairsTab';
import AssetCardDialog from './PurchaseParts/AssetCardDialog';
import AssetCategoriesTab from './PurchaseParts/AssetCategoriesTab';
import AssetRegisterDialog, { useAssetCategories } from './PurchaseParts/AssetRegisterDialog';
import { AssetContractsTab, RenewalsTab } from './PurchaseParts/AssetContractsTab';
import { printAssetLabels } from './PurchaseParts/assetPrint';
import PageHeader from './PurchaseParts/PageHeader';
import { AssetDirectoryTable, AssetInwardTable } from './PurchaseParts/assetTables';
import { ASSET_STATUS_OPTIONS, NO_ASSET_FILTERS, assetsToExcel, filterAssets, inwardRows } from './PurchaseParts/assetStock';

const TABS = [
  { value: 'GRN', label: 'Stock Inward (GRN)' },
  { value: 'DIRECTORY', label: 'Asset Directory', heading: 'ASSET DIRECTORY' },
  { value: 'EMPLOYEE', label: 'By Employee' },
  { value: 'REPAIRS', label: 'Repairs' },
  { value: 'CONTRACTS', label: 'AMC / Insurance' },
  { value: 'RENEWALS', label: 'Renewals' },
  { value: 'HISTORY', label: 'Assignment History' },
  { value: 'CATEGORIES', label: 'Categories' },
  { value: 'DISCARDED', label: 'Discarded Assets', heading: 'DISCARDED ASSETS' },
];

const isOnTab = (asset, tab) => (tab === 'DIRECTORY' ? asset.status !== 'DISCARDED' : asset.status === 'DISCARDED');

/** From / To (inward date), Status, Department, Branch, search; the Excel of what is shown, the import and the warranty mail. */
function AssetFilters({ filters, setFilters, departments, branches, categoryNames, showStatus, onExcel, onImport, onWarrantyMail }) {
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  const filtered = Object.keys(NO_ASSET_FILTERS).some((key) => filters[key] !== NO_ASSET_FILTERS[key]);
  return (
    <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
      <Field label="Inward From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
      <Field label="To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
      {showStatus && <Field label="Status" layout="col"><SelectBox className="tw:w-32" options={ASSET_STATUS_OPTIONS} value={filters.status} onValueChange={set('status')} /></Field>}
      <Field label="Department" layout="col">
        <SelectBox className="tw:w-40" clearable clearLabel="All" placeholder="All" options={departments} value={filters.department} onValueChange={(value) => set('department')(value || '')} />
      </Field>
      <Field label="Category" layout="col">
        <SelectBox className="tw:w-40" clearable clearLabel="All" placeholder="All" options={categoryNames} value={filters.category} onValueChange={(value) => set('category')(value || '')} />
      </Field>
      <Field label="Branch" layout="col">
        <SelectBox className="tw:w-36" clearable clearLabel="All" placeholder="All" options={branches} value={filters.branch} onValueChange={(value) => set('branch')(value || '')} />
      </Field>
      <Field label="Search" layout="col">
        <Input leftIcon={Search} data-allow-text="" className="tw:w-full tw:sm:w-[260px]" placeholder="Code, name, person..." value={filters.search}
          onChange={(event) => set('search')(event.target.value)} />
      </Field>
      {filtered && <Button onClick={() => setFilters(NO_ASSET_FILTERS)}><RotateCcw /> Clear</Button>}
      <div className="tw:ml-auto tw:flex tw:flex-wrap tw:gap-2">
        {onWarrantyMail && <Button onClick={onWarrantyMail}><Mail className="tw:text-primary" /> Expiry Mail</Button>}
        {onImport && <Button onClick={onImport}><Upload className="tw:text-primary" /> Import Excel</Button>}
        <Button onClick={onExcel}><Download className="tw:text-success" /> Export Excel</Button>
      </div>
    </div>
  );
}

export default function AssetManagement() {
  const [assets, setAssets] = useState([]);
  const [approvedPOs, setApprovedPOs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('GRN');
  const [cardId, setCardId] = useState(null); // the asset card open
  const [registerEdit, setRegisterEdit] = useState(null); // {} for a new asset, the asset to change
  const [categoryKey, setCategoryKey] = useState(0);
  const categories = useAssetCategories(categoryKey);
  const [filters, setFilters] = useState(NO_ASSET_FILTERS);
  const [ticked, setTicked] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadAssets = async () => {
    setLoading(true);
    try {
      setAssets(await purchaseApi.assets());
    } catch (error) {
      console.error(errorMessage(error));
    }
    setLoading(false);
  };

  const loadApprovedPOs = async () => {
    try {
      const purchaseOrders = await purchaseApi.purchaseOrders();
      setApprovedPOs(purchaseOrders.filter((po) => po.status === 'Approved'));
    } catch (error) {
      console.error(errorMessage(error));
    }
  };

  useEffect(() => {
    loadAssets();
    loadApprovedPOs();
  }, []);

  // a scanned QR label opens /asset-management?asset=AST-00001: show that asset's card, once
  const linkOpened = useRef(false);
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('asset');
    if (!wanted || linkOpened.current || !assets.length) return;
    linkOpened.current = true;
    const asset = assets.find((row) => String(row.assetTag || '').toUpperCase() === wanted.toUpperCase() || String(row.id) === wanted);
    if (!asset) { toast.error(`Asset ${wanted} not found`); return; }
    setActiveTab(asset.status === 'DISCARDED' ? 'DISCARDED' : 'DIRECTORY');
    setFilters({ ...NO_ASSET_FILTERS, search: asset.assetTag || '' });
    setCardId(asset.id);
  }, [assets]);

  // Every unit still to come on the PO line becomes its own asset. The screen stays on Stock Inward: a PO has several
  // lines, and the next one is received from the same list (the new assets are in the Asset Directory tab).
  const receiveItem = async ({ item, toReceive }) => {
    try {
      const reply = await purchaseApi.receiveAssetUnits(item.id);
      toast.success(`${reply.created} unit(s) of ${item.itemName} added to stock (${reply.units} in all) - see Asset Directory`);
      await Promise.all([loadAssets(), loadApprovedPOs()]);
    } catch (error) {
      toast.error(errorMessage(error) || `Could not add the ${toReceive} unit(s) to stock`);
    }
  };

  const changeTab = (tab) => { setActiveTab(tab); setTicked([]); };
  const dialogSaved = () => { setDialog(null); setTicked([]); loadAssets(); loadApprovedPOs(); setRefreshKey((key) => key + 1); };

  const inward = inwardRows(approvedPOs, assets);
  const tabAssets = assets.filter((asset) => isOnTab(asset, activeTab));
  const shownAssets = filterAssets(tabAssets, activeTab === 'DIRECTORY' ? filters : { ...filters, status: 'ALL' });
  const departments = useMemo(
    () => [...new Set(assets.map((asset) => String(asset.assignedDepartment || '').trim()).filter(Boolean))].sort(),
    [assets],
  );
  const branches = useMemo(
    () => [...new Set(assets.map((asset) => String(asset.branch || '').trim()).filter(Boolean))].sort(),
    [assets],
  );
  const categoryNames = useMemo(() => [...new Set(assets.map((asset) => String(asset.category || '').trim()).filter(Boolean))].sort(), [assets]);
  const openDialog = (kind, asset) => (kind === 'open' ? setCardId(asset.id) : setDialog({ kind, asset }));
  const tab = TABS.find((entry) => entry.value === activeTab);
  const tickedAssets = shownAssets.filter((asset) => ticked.includes(asset.id));
  const selection = activeTab === 'DIRECTORY' ? {
    keys: tickedAssets.map((asset) => asset.id),
    onToggle: (id) => setTicked((current) => (current.includes(id) ? current.filter((key) => key !== id) : [...current, id])),
    onToggleAll: () => setTicked(tickedAssets.length === shownAssets.length ? [] : shownAssets.map((asset) => asset.id)),
  } : undefined;
  const assignedTicked = tickedAssets.filter((asset) => asset.status === 'ASSIGNED');
  const repairableTicked = tickedAssets.filter((asset) => !asset.underRepair);

  const exportExcel = async () => {
    if (!shownAssets.length) { toast.error('Nothing to export'); return; }
    try {
      await assetsToExcel(shownAssets);
    } catch (error) {
      toast.error(`Could not make the Excel file: ${error.message}`);
    }
  };

  return (
    <div className="tw:flex tw:min-h-screen tw:flex-col tw:gap-4 tw:bg-page tw:p-3 tw:md:p-5">
      <PageHeader icon={Package} title="Asset & Stock Management" subtitle="Goods Receipt Note (GRN), Asset Assignment and History" />

      <Tabs value={activeTab} onValueChange={changeTab}>
        <TabsList className="tw:flex-wrap">
          {TABS.map((entry) => <TabsTrigger key={entry.value} value={entry.value} className="tw:font-bold">{entry.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      {activeTab === 'GRN' && (
        <Card>
          <CardHeader><CardTitle>Pending Stock Inwards (Approved POs)</CardTitle></CardHeader>
          <CardContent>
            <AssetInwardTable rows={inward} onReceive={receiveItem} onReceiveStock={(row) => setDialog({ kind: 'receiveStock', row })} />
            {inward.length > 0 && <div className="tw:text-right tw:font-bold tw:text-muted-foreground">Total Count: {inward.length}</div>}
          </CardContent>
        </Card>
      )}

      {activeTab === 'HISTORY' && <AssetHistoryTab />}

      {activeTab === 'REPAIRS' && <AssetRepairsTab refreshKey={refreshKey} onBack={(repair) => setDialog({ kind: 'repairBack', repair })} />}

      {activeTab === 'CONTRACTS' && <AssetContractsTab assets={assets} refreshKey={refreshKey} />}

      {activeTab === 'RENEWALS' && <RenewalsTab branch="ALL" refreshKey={refreshKey} onOpen={setCardId} />}

      {activeTab === 'CATEGORIES' && <AssetCategoriesTab categories={categories} assets={assets} onChanged={() => setCategoryKey((key) => key + 1)} />}

      {activeTab === 'EMPLOYEE' && <AssetEmployeeTab assets={assets} onReturn={(held) => setDialog({ kind: 'return', assets: held })} onChanged={loadAssets} />}

      {(activeTab === 'DIRECTORY' || activeTab === 'DISCARDED') && (loading ? <div>Loading assets...</div> : (
        <>
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
            <h3 className="tw:m-0 tw:text-sm tw:font-bold">{tab.heading}</h3>
            <Badge variant="info" className="tw:text-[11px]">Showing: {shownAssets.length} of {tabAssets.length}</Badge>
            {activeTab === 'DIRECTORY' && (
              <div className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:gap-2">
                <Button variant="default" onClick={() => setRegisterEdit({})}><Plus /> Add Asset</Button>
                <span className="tw:text-[11px] tw:text-muted-foreground">{tickedAssets.length ? `${tickedAssets.length} ticked` : 'Tick assets to work on several at once'}</span>
                <Button variant="default" disabled={!tickedAssets.length} onClick={() => setDialog({ kind: 'assign', assets: tickedAssets })}>
                  <UserPlus /> Assign Ticked
                </Button>
                <Button disabled={!assignedTicked.length} onClick={() => setDialog({ kind: 'return', assets: assignedTicked })}>
                  <Undo2 className="tw:text-warning" /> Return Ticked
                </Button>
                <Button disabled={!tickedAssets.length} onClick={() => setDialog({ kind: 'bill', assets: tickedAssets })}>
                  <FileText className="tw:text-primary" /> Upload Bill Ticked
                </Button>
                <Button disabled={!tickedAssets.length} onClick={() => printAssetLabels(tickedAssets)}>
                  <QrCode className="tw:text-primary" /> Print QR Labels
                </Button>
                <Button disabled={!repairableTicked.length} onClick={() => setDialog({ kind: 'repair', assets: repairableTicked })}>
                  <Wrench className="tw:text-warning" /> Repair Ticked
                </Button>
                <Button disabled={!tickedAssets.length} onClick={() => setDialog({ kind: 'move', assets: tickedAssets })}>
                  <MapPin className="tw:text-primary" /> Move Branch
                </Button>
                <Button disabled={!tickedAssets.length} title="Consumables taken in as assets by mistake: they become a count in consumable stock"
                  onClick={() => setDialog({ kind: 'toStock', assets: tickedAssets })}>
                  <PackageOpen className="tw:text-warning" /> Move to Consumables
                </Button>
              </div>
            )}
          </div>
          <AssetFilters filters={filters} setFilters={setFilters} departments={departments} branches={branches} categoryNames={categoryNames} showStatus={activeTab === 'DIRECTORY'}
            onExcel={exportExcel}
            onImport={activeTab === 'DIRECTORY' ? () => setDialog({ kind: 'import' }) : undefined}
            onWarrantyMail={activeTab === 'DIRECTORY' ? () => setDialog({ kind: 'warrantyMail' }) : undefined} />
          <Card>
            <CardContent className="tw:p-3 tw:md:p-5">
              <AssetDirectoryTable assets={shownAssets} selection={selection} onOpenDialog={openDialog} />
            </CardContent>
          </Card>
        </>
      ))}

      {dialog && <AssetDialog dialog={dialog} allAssets={assets} onClose={() => setDialog(null)} onSaved={dialogSaved} />}
      {cardId && !registerEdit && (
        <AssetCardDialog assetId={cardId} onClose={() => setCardId(null)} onEdit={(asset) => setRegisterEdit(asset)} onChanged={loadAssets} />
      )}
      {registerEdit && (
        <AssetRegisterDialog asset={registerEdit.id ? registerEdit : null} categories={categories} onClose={() => setRegisterEdit(null)}
          onSaved={(saved) => { setRegisterEdit(null); loadAssets(); setRefreshKey((key) => key + 1); if (saved && saved.id) setCardId(saved.id); }} />
      )}
    </div>
  );
}
