// "Work pending": the lists the admin acts on, each line opening its screen.
import { useNavigate } from 'react-router-dom';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { ukDate } from '../PurchaseParts/purchaseFormat';
import { rupees } from './AdminCharts';

const day = (value) => (value ? ukDate(value) : '');

function TodoList({ title, rows, tone, line, onOpen, emptyText }) {
  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:rounded-md tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:border-b tw:border-border tw:px-3 tw:py-1.5">
        <b className="tw:text-entry">{title}</b>
        <Badge variant={rows.length ? tone : 'success'}>{rows.length}</Badge>
      </div>
      <div className="tw:max-h-56 tw:overflow-auto">
        {!rows.length && <p className="tw:m-0 tw:px-3 tw:py-3 tw:text-[11px] tw:text-success">{emptyText}</p>}
        {rows.map((row, index) => {
          const [main, sub, right] = line(row);
          return (
            <button key={index} type="button" onClick={() => onOpen(row)}
              className="tw:flex tw:w-full tw:items-start tw:justify-between tw:gap-2 tw:border-b tw:border-border/60 tw:bg-transparent tw:px-3 tw:py-1.5 tw:text-left tw:hover:bg-accent">
              <span className="tw:min-w-0">
                <span className="tw:block tw:truncate tw:text-entry tw:font-semibold">{main}</span>
                <span className="tw:block tw:truncate tw:text-[11px] tw:text-muted-foreground">{sub}</span>
              </span>
              <span className="tw:shrink-0 tw:text-[11px] tw:font-bold">{right}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminTodo({ todo }) {
  const navigate = useNavigate();
  return (
    <Card>
      <CardHeader className="tw:mx-3 tw:mb-1 tw:justify-start tw:border-b tw:border-border tw:px-0 tw:pb-1">
        <CardTitle>Work Pending</CardTitle>
      </CardHeader>
      <CardContent className="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] tw:gap-2">
        <TodoList title="PO waiting approval (2+ days)" rows={todo.waitingApproval} tone="warning" emptyText="No PO is waiting."
          line={(row) => [row.poNumber, `${row.vendor || '-'} · ${row.branch || '-'} · ${rupees(row.amount)}`, `${row.days} days`]}
          onOpen={(row) => navigate(`/po-approval/${row.id}`)} />
        <TodoList title="GRN pending (approved, not received)" rows={todo.grnPending} tone="warning" emptyText="Everything approved has come in."
          line={(row) => [row.item, `${row.poNumber} · ${row.branch || '-'} · approved ${day(row.approvedOn)}`, `${row.qty} · ${rupees(row.value)}`]}
          onOpen={() => navigate('/asset-management')} />
        <TodoList title="Repairs past the expected date" rows={todo.overdueRepairs} tone="danger" emptyText="No repair is late."
          line={(row) => [`${row.assetTag} ${row.assetName}`, `${row.vendor || '-'} · expected ${day(row.expectedDate)}`, `${row.days} days late`]}
          onOpen={() => navigate('/asset-management')} />
        <TodoList title="Low stock (order these)" rows={todo.lowStock} tone="danger" emptyText="No consumable is low."
          line={(row) => [row.name, row.branch || '-', `${row.balance} / ${row.minLevel} ${row.unit}`]}
          onOpen={() => navigate('/consumables')} />
        <TodoList title={`Warranties ending in 30 days`} rows={todo.warranties} tone="warning" emptyText="No warranty is ending soon."
          line={(row) => [`${row.assetTag} ${row.assetName}`, `${row.assignedTo || 'In stock'} · till ${day(row.warrantyExpiryDate)}`, row.days < 0 ? 'Ended' : `${row.days} days`]}
          onOpen={(row) => navigate(`/asset-management?asset=${encodeURIComponent(row.assetTag || row.id)}`)} />
      </CardContent>
    </Card>
  );
}
