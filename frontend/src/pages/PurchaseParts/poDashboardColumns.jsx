import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle, ChevronDown, Eye } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActionMenu, Badge, Button } from '@/components/ui';
import StatusBadge from './StatusBadge';
import { poMenuItems, poRowActions, poViewPath } from './poRowActions';
import { actionTime, rupeesGrouped, shortTime, ukDate, vendorName } from './purchaseFormat';

const PO_STATUS_TONES = { Approved: { variant: 'success' }, Rejected: { variant: 'danger' } };
const isDecided = (po) => po.status !== 'Pending Approval' && po.status !== 'Draft';

function SubmittedCell({ po }) {
  const submitted = po.submittedAt || po.createdAt;
  return (
    <>
      <div className="tw:font-medium">{ukDate(submitted)}</div>
      <div className="tw:text-[11px] tw:text-muted-foreground">{shortTime(submitted)}</div>
    </>
  );
}

const uniqueItemValues = (po, pick) =>
  [...new Set((po.items || []).map(pick).map((value) => String(value || '').trim()).filter(Boolean))];

function ListTextCell({ values, className }) {
  if (!values.length) return <span className="tw:text-muted-foreground">-</span>;
  const text = values.join(', ');
  return (
    <div className={cn('tw:max-w-[150px] tw:truncate', className)} title={text}>
      {text}
    </div>
  );
}

function ItemsCell({ po }) {
  const items = po.items || [];
  const firstItemName = items.length ? items[0].itemName : 'No Items';
  const moreText = items.length > 1 ? `(+${items.length - 1} more)` : '';
  return (
    <div className="tw:max-w-[220px] tw:truncate tw:text-muted-foreground" title={`${firstItemName}${moreText ? ` ${moreText}` : ''}`}>
      {firstItemName}
      {moreText && <i className="tw:ml-1">{moreText}</i>}
    </div>
  );
}

function StatusCell({ po }) {
  const approved = po.status === 'Approved';
  const RemarkIcon = approved ? CheckCircle : AlertCircle;
  const decidedAt = actionTime(po);
  return (
    <>
      {po.directorRemarks
        ? (
          <span className={cn('tw:inline-flex tw:items-center tw:gap-1.5 tw:rounded-sm tw:border tw:px-2 tw:py-1 tw:text-[11px] tw:font-bold tw:whitespace-normal tw:uppercase',
            approved ? 'tw:border-success/30 tw:bg-success/10 tw:text-success' : 'tw:border-destructive/30 tw:bg-destructive/10 tw:text-destructive')}>
            <RemarkIcon className="tw:size-3 tw:shrink-0" />
            {po.directorRemarks}
          </span>
        )
        : <StatusBadge status={po.status} tones={PO_STATUS_TONES} />}
      {decidedAt && isDecided(po) && (
        <div className="tw:mt-0.5 tw:text-[10px] tw:font-bold tw:text-muted-foreground">ON {ukDate(decidedAt)} AT {shortTime(decidedAt)}</div>
      )}
    </>
  );
}

// An admin / a Director can have several actions on a row: View, then an "Actions" menu with labelled items.
// Everyone else has at most four (View, Edit, Resend, Delete): labelled buttons on one line.
function ActionCell({ po, canDecide, ...handlers }) {
  const actions = poRowActions(po, { canDecide, ...handlers });
  return (
    <div className="tw:flex tw:flex-nowrap tw:items-center tw:justify-center tw:gap-1">
      <Button asChild size="sm" className="tw:text-primary" title={`View ${po.poNumber}`}>
        <Link to={poViewPath(po)}><Eye /> View</Link>
      </Button>
      {canDecide
        ? actions.length > 0 && (
          <ActionMenu align="end" items={poMenuItems(po, actions)}
            trigger={<Button size="sm" title={`What can be done with ${po.poNumber}`}>Actions <ChevronDown /></Button>} />
        )
        : actions.map(({ key, label, title, icon: Icon, variant, onSelect }) => (
          <Button key={key} size="sm" variant={variant} title={title} onClick={onSelect}><Icon /> {label}</Button>
        ))}
    </div>
  );
}

export function poDashboardColumns({ firstRowNumber, ...actions }) {
  return [
    { key: 'srNo', header: 'Sr.', width: 40, cell: (po, index) => firstRowNumber + index },
    { key: 'poNumber', header: 'PO Number', cell: (po) => <Badge variant="info" className="tw:rounded-sm tw:text-[11px]">{po.poNumber}</Badge> },
    { key: 'submitted', header: 'Submitted On', cell: (po) => <SubmittedCell po={po} /> },
    { key: 'vendor', header: 'Vendor', className: 'tw:font-semibold', cell: vendorName },
    { key: 'items', header: 'Items', cell: (po) => <ItemsCell po={po} /> },
    {
      key: 'department', header: 'Department',
      cell: (po) => <ListTextCell values={uniqueItemValues(po, (item) => item.department || item.Department?.name)} className="tw:font-medium tw:text-primary" />,
    },
    {
      key: 'employee', header: 'Employee',
      cell: (po) => <ListTextCell values={uniqueItemValues(po, (item) => item.employeeName)} />,
    },
    { key: 'branch', header: 'Branch', cell: (po) => <Badge variant="outline" className="tw:rounded-sm tw:text-[11px] tw:font-normal">{po.branch}</Badge> },
    { key: 'totalAmount', header: 'Total Amount', align: 'right', className: 'tw:font-bold', cell: (po) => rupeesGrouped(po.totalAmount) },
    { key: 'status', header: 'Status', className: 'tw:min-w-[150px] tw:whitespace-normal', cell: (po) => <StatusCell po={po} /> },
    { key: 'action', header: 'Actions', align: 'center', className: 'tw:whitespace-nowrap', cell: (po) => <ActionCell po={po} {...actions} /> },
  ];
}
