import { useMemo, useState } from 'react';
import { ClipboardCheck, Printer, Search, Undo2 } from 'lucide-react';
import { Badge, Button, Card, CardContent, DataTable, Field, Input } from '@/components/ui';
import { printClearance, printHandoverSlip } from './assetPrint';
import { employeeHoldings } from './assetStock';
import { rupees, ukDate } from './purchaseFormat';

const EMPLOYEE_COLUMNS = [
  { key: 'employee', header: 'Employee', cell: (row) => <b>{row.employee}</b> },
  { key: 'departments', header: 'Department' },
  { key: 'count', header: 'Assets', width: 70 },
  { key: 'value', header: 'Value', width: 110, cell: (row) => rupees(row.value) },
];

const HELD_COLUMNS = [
  { key: 'assetTag', header: 'Asset Code', cell: (asset) => <b className="tw:text-primary">{asset.assetTag}</b> },
  { key: 'assetName', header: 'Asset' },
  { key: 'assignedDepartment', header: 'Department' },
  { key: 'assignedDate', header: 'Given On', cell: (asset) => (asset.assignedDate ? ukDate(asset.assignedDate) : '') },
  { key: 'purchaseValue', header: 'Value', cell: (asset) => (asset.purchaseValue ? rupees(asset.purchaseValue) : '') },
];

// the latest day any of these assets was given, for a reprinted handover slip
const lastGiven = (assets) => assets.map((asset) => asset.assignedDate).filter(Boolean).sort().pop();

/**
 * By Employee: who holds which assets. Picking an employee lists their assets, with a handover slip to reprint,
 * the exit clearance list to print when they leave, and Return All to take everything back into stock.
 */
export default function AssetEmployeeTab({ assets, onReturn }) {
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState('');
  const holdings = useMemo(() => employeeHoldings(assets), [assets]);
  const needle = search.trim().toLowerCase();
  const shown = holdings.filter((row) => !needle || row.employee.toLowerCase().includes(needle) || row.departments.toLowerCase().includes(needle));
  const current = holdings.find((row) => row.key === picked);

  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3">
        <h3 className="tw:m-0 tw:text-sm tw:font-bold">ASSETS BY EMPLOYEE</h3>
        <Badge variant="info" className="tw:text-[11px]">{holdings.length} employee(s)</Badge>
        <Field label="Search" layout="col" className="tw:ml-auto">
          <Input leftIcon={Search} data-allow-text="" className="tw:w-full tw:sm:w-[260px]" placeholder="Employee or department..."
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </Field>
      </div>
      <Card>
        <CardContent className="tw:p-3 tw:md:p-5">
          <DataTable columns={EMPLOYEE_COLUMNS} rows={shown} rowKey="key" onRowClick={(row) => setPicked(row.key)}
            rowClassName={(row) => (row.key === picked ? 'tw:bg-primary/10' : '')}
            emptyText="No asset is assigned to an employee yet" className="tw:text-entry" />
        </CardContent>
      </Card>

      {current && (
        <Card>
          <CardContent className="tw:flex tw:flex-col tw:gap-3 tw:p-3 tw:md:p-5">
            <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
              <h3 className="tw:m-0 tw:text-sm tw:font-bold">{current.employee}</h3>
              <span className="tw:text-[11px] tw:text-muted-foreground">{current.count} asset(s), {rupees(current.value)}</span>
              <div className="tw:ml-auto tw:flex tw:flex-wrap tw:gap-2">
                <Button onClick={() => printHandoverSlip({ assets: current.assets, assignedTo: current.employee, department: current.departments, date: lastGiven(current.assets) })}>
                  <Printer className="tw:text-primary" /> Handover Slip
                </Button>
                <Button onClick={() => printClearance(current.employee, current.assets)}>
                  <ClipboardCheck className="tw:text-success" /> Exit Clearance
                </Button>
                <Button variant="warning" onClick={() => onReturn(current.assets)}><Undo2 /> Return All</Button>
              </div>
            </div>
            <DataTable columns={HELD_COLUMNS} rows={current.assets} className="tw:text-entry" />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
