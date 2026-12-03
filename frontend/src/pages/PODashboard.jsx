import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getUser } from '../utils/permissions';
import { askConfirm } from '../components/common/askConfirm';
import { errorMessage } from '@/services/axiosInstance';
import { ActionMenu, Badge, DataTable, PAGE_SIZE_OPTIONS, Pagination } from '@/components/ui';
import { purchaseApi } from './PurchaseParts/purchaseApi';
import PoDecisionModal from './PurchaseParts/PoDecisionModal';
import { poDashboardColumns } from './PurchaseParts/poDashboardColumns';
import { poMenuItems, poRowActions, poViewPath } from './PurchaseParts/poRowActions';

const PAGE_SIZE_KEY = 'poDash.perPage';
// typing in the search box asks the server once the typing pauses, not on every key
const SEARCH_DELAY_MS = 300;

function readPageSize() {
  try {
    const saved = Number(localStorage.getItem(PAGE_SIZE_KEY));
    return PAGE_SIZE_OPTIONS.includes(saved) ? saved : PAGE_SIZE_OPTIONS[0];
  } catch {
    return PAGE_SIZE_OPTIONS[0];
  }
}

function keepPageSize(size) {
  try {
    localStorage.setItem(PAGE_SIZE_KEY, String(size));
  } catch {
    // the size is then only kept until the page is left
  }
}

/** The search text, passed on only after it has not changed for a moment. */
function useSettledValue(value, delayMs) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/**
 * The PO list of Purchase Management. The page, page size and filters are kept in state and sent to GET /api/po as
 * query parameters; the server filters, counts and returns only that page (not every PO).
 */
export default function PODashboard({ externalSearchTerm = '', externalStatusFilter = 'All', externalBranchFilter = 'All', onEditPo }) {
  const [pageData, setPageData] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(readPageSize);
  const [deciding, setDeciding] = useState(null);
  const [rowMenu, setRowMenu] = useState(null);
  const latestRequest = useRef(0);
  const navigate = useNavigate();
  const search = useSettledValue(externalSearchTerm.trim(), SEARCH_DELAY_MS);

  // An admin or a Director (the PO approver) approves, rejects or holds a PO from this list.
  const role = String(getUser().role || '').toLowerCase();
  const canDecide = role === 'admin' || role === 'director';
  const isDirector = role === 'director';

  const loadPurchaseOrders = useCallback(async () => {
    const request = ++latestRequest.current; // a slower answer of an earlier page / filter is dropped
    setLoading(true);
    try {
      const answer = await purchaseApi.purchaseOrderPage({
        page,
        pageSize,
        search: search || undefined,
        status: externalStatusFilter,
        branch: externalBranchFilter,
      });
      if (request !== latestRequest.current) return;
      setPageData({ rows: answer.rows || [], total: answer.total || 0 });
      if (answer.page && answer.page !== page) setPage(answer.page); // e.g. the last page emptied by a delete
    } catch (error) {
      if (request === latestRequest.current) toast.error('Could not load the POs: ' + errorMessage(error));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [page, pageSize, search, externalStatusFilter, externalBranchFilter]);

  // other filters: start again at page 1 - set while rendering, so the server is asked once (not for the old page first)
  const filterKey = [search, externalStatusFilter, externalBranchFilter].join('|');
  const [shownFilterKey, setShownFilterKey] = useState(filterKey);
  if (shownFilterKey !== filterKey) {
    setShownFilterKey(filterKey);
    setPage(1);
  }

  useEffect(() => { loadPurchaseOrders(); }, [loadPurchaseOrders]);

  const changePageSize = (size) => { setPageSize(size); setPage(1); keepPageSize(size); };

  // the popup says where the request goes (department-wise from PO items, else global Settings)
  const approvalContactNote = async (poId) => {
    try {
      const contact = await purchaseApi.approvalContact(poId);
      return [
        'E-mail: ' + (contact?.email || 'not set in Settings - no e-mail is sent'),
        'WhatsApp: ' + (contact?.phone || 'not set - no WhatsApp is sent'),
      ].join('\n');
    } catch (error) {
      return 'Could not read the director contact: ' + errorMessage(error);
    }
  };

  const resendToDirector = async (po) => {
    const note = await approvalContactNote(po.id);
    if (!(await askConfirm({ title: 'Resend PO', message: 'Resend approval request to Director via Email & WhatsApp?', note, okLabel: 'Resend' }))) return;
    try {
      const reply = await purchaseApi.resendPurchaseOrder(po.id);
      if (reply?.success === false) {
        toast.error(reply.message || 'The PO was not sent again');
        loadPurchaseOrders();
        return;
      }
      toast.success(reply.message || 'Resent successfully!');
    } catch (error) {
      // 409: the PO is Approved / Rejected / Draft by now - the server says why and sends nothing
      toast.error(errorMessage(error) || 'Error resending PO');
      if (error.response?.status === 409) loadPurchaseOrders();
    }
  };

  const deletePurchaseOrder = async (po) => {
    if (!(await askConfirm({ title: 'Delete PO', message: 'Are you sure you want to delete this Purchase Order?', okLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await purchaseApi.deletePurchaseOrder(po.id);
      loadPurchaseOrders();
    } catch {
      toast.error('Error deleting PO');
    }
  };

  const firstRowNumber = (page - 1) * pageSize + 1;
  const rowHandlers = {
    canDecide,
    isDirector,
    onDecide: (po, status) => setDeciding({ po, status }),
    onEdit: onEditPo,
    onResend: resendToDirector,
    onDelete: deletePurchaseOrder,
  };
  const columns = poDashboardColumns({ firstRowNumber, ...rowHandlers });
  // right-click on a row: the same labelled actions as the row's buttons, like the Import job list
  const openRowMenu = (po, event) => setRowMenu({
    x: event.clientX,
    y: event.clientY,
    items: poMenuItems(po, poRowActions(po, rowHandlers), { onView: (row) => navigate(poViewPath(row)) }),
  });

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-3">
      <span className="tw:text-entry tw:font-bold tw:text-muted-foreground">
        Total POs Found: <Badge variant="info" className="tw:text-[11px]">{pageData.total}</Badge>
      </span>

      <DataTable columns={columns} rows={pageData.rows} onRowContextMenu={openRowMenu}
        emptyText={loading ? 'Loading...' : 'No Purchase Orders match your search.'}
        className={loading ? 'tw:text-entry tw:opacity-60' : 'tw:text-entry'} />
      {pageData.total > 0 && (
        <Pagination page={page} pageSize={pageSize} total={pageData.total} disabled={loading}
          onPageChange={setPage} onPageSizeChange={changePageSize} />
      )}

      {rowMenu && <ActionMenu key={`${rowMenu.x}-${rowMenu.y}`} open position={rowMenu} items={rowMenu.items} onOpenChange={(open) => !open && setRowMenu(null)} />}
      {deciding && (
        <PoDecisionModal po={deciding.po} status={deciding.status} onClose={() => setDeciding(null)}
          onDecided={() => { setDeciding(null); loadPurchaseOrders(); }} />
      )}
    </div>
  );
}
