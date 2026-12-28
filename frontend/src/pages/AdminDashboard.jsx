import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, Calendar, ClipboardList, Download, Hourglass, IndianRupee, LifeBuoy, Package, PackageOpen, RefreshCw } from 'lucide-react';
import { Button, DateInput, Field, SelectBox, StatCard } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { dashboardApi } from './DashboardParts/dashboardApi';
import { useBranchNames } from './PurchaseParts/AssetMoreDialogs';
import { MonthCompareChart, RankChart, rupees } from './AdminDashboardParts/AdminCharts';
import AdminTodo from './AdminDashboardParts/AdminTodo';
import { dashboardToExcel } from './AdminDashboardParts/adminExcel';

const IST_MS = 5.5 * 3600000;
const todayIso = () => new Date(Date.now() + IST_MS).toISOString().slice(0, 10);
const fyStartOf = (iso) => `${Number(iso.slice(0, 4)) - (Number(iso.slice(5, 7)) < 4 ? 1 : 0)}-04-01`;
const PRESETS = [
  { label: 'This FY', range: () => ({ from: fyStartOf(todayIso()), to: todayIso() }) },
  {
    label: 'Last FY',
    range: () => {
      const start = Number(fyStartOf(todayIso()).slice(0, 4)) - 1;
      return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
    },
  },
  { label: 'This Month', range: () => ({ from: `${todayIso().slice(0, 7)}-01`, to: todayIso() }) },
];

// the change from last year as +12% / -8% (nothing when last year had none)
const changeText = (now, before) => {
  if (!before) return '';
  const change = Math.round(((now - before) / before) * 100);
  return `${change >= 0 ? '+' : ''}${change}% vs last year`;
};

function Sub({ children }) {
  return <span className="tw:mt-0.5 tw:block tw:text-[11px] tw:font-semibold tw:text-muted-foreground">{children}</span>;
}

/**
 * Admin Dashboard: purchase, assets and consumables for a period and a branch - figures that open their screens,
 * the work pending, the charts, and the whole of it as one Excel file.
 */
export default function AdminDashboard() {
  const navigate = useNavigate();
  const branchNames = useBranchNames();
  const [filters, setFilters] = useState({ ...PRESETS[0].range(), branch: 'ALL' });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await dashboardApi.adminSummary(filters));
    } catch (failure) {
      setError(errorMessage(failure) || 'Failed to load dashboard data');
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, [filters.from, filters.to, filters.branch]);

  const branchOptions = useMemo(() => [{ value: 'ALL', label: 'All branches' }, ...branchNames.map((row) => ({ value: row.name, label: row.name }))], [branchNames]);
  const exportExcel = async () => {
    try {
      await dashboardToExcel(data);
    } catch (failure) {
      toast.error(`Could not make the Excel file: ${failure.message}`);
    }
  };
  const kpis = data && data.kpis;
  const charts = data && data.charts;

  return (
    <div className="tw:flex tw:flex-col tw:gap-2 tw:px-3 tw:py-2">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-2">
        <h2 className="tw:m-0 tw:mr-auto tw:text-sm tw:font-semibold tw:text-foreground">Admin Dashboard</h2>
        {PRESETS.map((preset) => (
          <Button key={preset.label} size="sm" onClick={() => setFilters((current) => ({ ...current, ...preset.range() }))}>{preset.label}</Button>
        ))}
        <Field label="From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
        <Field label="To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
        <Field label="Branch" layout="col"><SelectBox className="tw:w-44" options={branchOptions} value={filters.branch} onValueChange={(value) => set('branch')(value || 'ALL')} /></Field>
        <Button onClick={load} disabled={loading}><RefreshCw /> Refresh</Button>
        <Button variant="default" disabled={!data} onClick={exportExcel}><Download /> Export Excel</Button>
      </div>

      {loading && !data && <p className="tw:m-0 tw:flex tw:h-[200px] tw:items-center tw:justify-center tw:text-base tw:text-muted-foreground">Loading analytics...</p>}
      {error && <div className="tw:rounded-sm tw:border tw:border-destructive/30 tw:bg-destructive/5 tw:p-4 tw:text-destructive">{error}</div>}

      {data && (
        <>
          <div className="tw:grid tw:grid-cols-[repeat(auto-fit,minmax(min(210px,100%),1fr))] tw:gap-2">
            <StatCard tone="warning" icon={Hourglass} label="PO Pending Approval" onClick={() => navigate('/purchase-management')}
              value={<>{kpis.pendingApproval.count}<Sub>{rupees(kpis.pendingApproval.amount)}</Sub></>} />
            <StatCard tone="primary" icon={IndianRupee} label="Approved POs (period)" onClick={() => navigate('/purchase-management')}
              value={<>{rupees(kpis.approved.amount)}<Sub>{kpis.approved.count} PO(s) {changeText(kpis.approved.amount, kpis.approved.lastYear) && `· ${changeText(kpis.approved.amount, kpis.approved.lastYear)}`}</Sub></>} />
            <StatCard tone="success" icon={Calendar} label="Approved This Month" value={rupees(kpis.thisMonth.amount)} />
            <StatCard tone="warning" icon={ClipboardList} label="GRN Pending" onClick={() => navigate('/asset-management')}
              value={<>{kpis.grnPending.lines} line(s)<Sub>{rupees(kpis.grnPending.amount)}</Sub></>} />
            <StatCard tone="primary" icon={Package} label="Assets" onClick={() => navigate('/asset-management')}
              value={<>{kpis.assets.total}<Sub>{kpis.assets.assigned} assigned · {kpis.assets.inStock} in stock · {kpis.assets.underRepair} repair</Sub></>} />
            <StatCard tone={kpis.lowStock ? 'danger' : 'success'} icon={AlertTriangle} label="Low Stock Items" onClick={() => navigate('/consumables')}
              value={<>{kpis.lowStock}<Sub>{kpis.lowStock ? 'to order' : 'all fine'}</Sub></>} />
            {kpis.helpdesk && (
              <StatCard tone={kpis.helpdesk.urgent || kpis.helpdesk.overdue ? 'danger' : 'primary'} icon={LifeBuoy} label="Help Desk Tickets" onClick={() => navigate('/helpdesk')}
                value={<>{kpis.helpdesk.open}<Sub>{kpis.helpdesk.urgent} urgent · {kpis.helpdesk.overdue || 0} late · {kpis.helpdesk.unassigned} with nobody</Sub></>} />
            )}
            <StatCard tone="success" icon={PackageOpen} label="Consumables Issued (period)" onClick={() => navigate('/consumables')}
              value={<>{rupees(kpis.consumables.issuedInRange)}<Sub>this month {rupees(kpis.consumables.issuedThisMonth)} · stock {rupees(kpis.consumables.stockValue)}</Sub></>} />
          </div>

          <AdminTodo todo={data.todo} />

          <MonthCompareChart months={charts.monthly} />
          <div className="tw:grid tw:grid-cols-1 tw:gap-2 tw:lg:grid-cols-2">
            <RankChart title="Spend by Branch" rows={charts.byBranch} />
            <RankChart title="Top Vendors" rows={charts.topVendors} />
            <RankChart title="Spend by Department" rows={charts.byDepartment} note="PO lines with GST" />
            <RankChart title="Spend by Category" rows={charts.byCategory} />
            <RankChart title="Consumables Issued by Department" rows={charts.consumablesByDepartment} emptyText="Nothing issued in these dates" />
            <RankChart title="Assets by Category" rows={charts.assetsByCategory} money={false} note="count, today" emptyText="No assets" />
            <RankChart title="Assets by Branch" rows={charts.assetsByBranch} money={false} note="count, today" emptyText="No assets" />
            <RankChart title="Asset Value by Category" rows={charts.assetValueByCategory} note="purchase value, today" emptyText="No assets" />
          </div>
        </>
      )}
    </div>
  );
}
