import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, ShoppingCart } from 'lucide-react';
import { getUser } from '../utils/permissions';
import { errorMessage } from '@/services/axiosInstance';
import { Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import PODashboard from './PODashboard';
import AdvancedPO from './AdvancedPO';
import { purchaseApi } from './PurchaseParts/purchaseApi';
import PageHeader from './PurchaseParts/PageHeader';
import ScreenTabStrip from './PurchaseParts/ScreenTabStrip';
import { branchRows, PO_STATUS_FILTERS, poBranches } from './PurchaseParts/purchaseFormat';

const DASHBOARD_TAB = { key: 'DASHBOARD', label: 'PO Dashboard' };
const CREATE_TAB = { key: 'CREATE', label: 'Create New PO' };

function DashboardFilters({ searchTerm, onSearchTerm, statusFilter, onStatusFilter, branchFilter, onBranchFilter, branches }) {
  const branchOptions = [{ value: 'All', label: 'ALL BRANCHES' }, ...branches.map((branch) => ({ value: branch.branchName, label: branch.branchName }))];
  return (
    <FieldGrid>
      <Field label="Search">
        <Input leftIcon={Search} data-allow-text="" placeholder="PO number or vendor..."
          value={searchTerm} onChange={(event) => onSearchTerm(event.target.value)} />
      </Field>
      <Field label="Status">
        <SelectBox className="tw:w-full" value={statusFilter} onValueChange={onStatusFilter} options={PO_STATUS_FILTERS} />
      </Field>
      <Field label="Branch">
        <SelectBox className="tw:w-full" value={branchFilter} onValueChange={onBranchFilter} options={branchOptions} />
      </Field>
    </FieldGrid>
  );
}

export default function PurchaseOrderMaster() {
  // opened from a Help Desk ticket (/purchase-management?ticket=12): the Create tab starts with that ticket's details
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const ticketId = searchParams.get('ticket');
  const [activeTab, setActiveTab] = useState(ticketId ? CREATE_TAB.key : DASHBOARD_TAB.key);
  const [searchTerm, setSearchTerm] = useState('');
  // A Director (the PO approver) opens on the POs waiting for him and does not make POs.
  const isDirector = String(getUser().role || '').toLowerCase() === 'director';
  const [statusFilter, setStatusFilter] = useState(isDirector ? 'Pending Approval' : 'All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [branches, setBranches] = useState([]);
  // the PO being changed on the Create tab ({ id, poNumber }); null = the tab makes a new PO
  const [editingPo, setEditingPo] = useState(null);

  useEffect(() => {
    const loadBranches = async () => {
      try {
        const body = await purchaseApi.companyBranches();
        if (body?.success) setBranches(poBranches(branchRows(body)));
      } catch (error) {
        console.error('Failed to fetch branches', errorMessage(error));
      }
    };
    loadBranches();
  }, []);

  const createTab = editingPo ? { ...CREATE_TAB, label: `Edit PO ${editingPo.poNumber || ''}`.trim() } : CREATE_TAB;
  const tabs = isDirector ? [DASHBOARD_TAB] : [DASHBOARD_TAB, createTab];

  // opening a tab from the strip always leaves edit mode, so the Create tab then starts an empty new PO
  const changeTab = (tabKey) => { setEditingPo(null); setActiveTab(tabKey); };
  const startEdit = (po) => { setEditingPo({ id: po.id, poNumber: po.poNumber }); setActiveTab(CREATE_TAB.key); };
  const finishEdit = () => { setEditingPo(null); setActiveTab(DASHBOARD_TAB.key); };

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-3">
      <PageHeader icon={ShoppingCart} title="Purchase Management" />

      <div className="glass-panel entry-lg tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:p-0">
        <ScreenTabStrip tabs={tabs} activeTab={activeTab} onTabChange={changeTab} />

        <div className="entry-lg-body tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-3 tw:p-2 tw:md:p-4">
          {activeTab === DASHBOARD_TAB.key && (
            <>
              <DashboardFilters
                searchTerm={searchTerm} onSearchTerm={setSearchTerm}
                statusFilter={statusFilter} onStatusFilter={setStatusFilter}
                branchFilter={branchFilter} onBranchFilter={setBranchFilter}
                branches={branches}
              />
              <PODashboard externalSearchTerm={searchTerm} externalStatusFilter={statusFilter} externalBranchFilter={branchFilter} onEditPo={startEdit} />
            </>
          )}
          {activeTab === CREATE_TAB.key && !isDirector && (
            <AdvancedPO key={editingPo ? `edit-${editingPo.id}` : `new-${ticketId || ''}`} editPo={editingPo} forTicketId={editingPo ? null : ticketId}
              onTicketPoSaved={(ticket) => navigate(`/helpdesk?ticket=${ticket}`)} onLeaveTicket={() => setSearchParams({}, { replace: true })}
              onEditSaved={finishEdit} onCancelEdit={() => setEditingPo(null)} />
          )}
        </div>
      </div>
    </div>
  );
}
