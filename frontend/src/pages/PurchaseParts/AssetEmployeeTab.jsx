import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { ClipboardCheck, Link2, Printer, Search, Undo2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, DataTable, Field, Input, Modal } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import { printClearance, printHandoverSlip } from './assetPrint';
import { employeeHoldings, networkText } from './assetStock';
import { rupees, ukDate } from './purchaseFormat';

// seat and mobile come from the user list, so they are empty for a name typed before names came from that list
const employeeColumns = (userOf) => [
  { key: 'employee', header: 'Employee', cell: (row) => <b>{row.employee}</b> },
  { key: 'departments', header: 'Department' },
  { key: 'seatNo', header: 'Seat No.', cell: (row) => userOf(row)?.seatNo || '' },
  { key: 'mobile', header: 'Mobile', cell: (row) => userOf(row)?.mobile || '' },
  { key: 'count', header: 'Assets', width: 70 },
  { key: 'value', header: 'Value', width: 110, cell: (row) => rupees(row.value) },
];

const HELD_COLUMNS = [
  { key: 'assetTag', header: 'Asset Code', cell: (asset) => <b className="tw:text-primary">{asset.assetTag}</b> },
  { key: 'assetName', header: 'Asset' },
  { key: 'network', header: 'IP / Computer Name', cell: (asset) => networkText(asset) },
  { key: 'assignedDepartment', header: 'Department' },
  { key: 'assignedDate', header: 'Given On', cell: (asset) => (asset.assignedDate ? ukDate(asset.assignedDate) : '') },
  { key: 'purchaseValue', header: 'Value', cell: (asset) => (asset.purchaseValue ? rupees(asset.purchaseValue) : '') },
];

// Where the employee sits and how to reach him, from the user list. Nothing is shown for a name that is not a user.
function EmployeeCard({ user }) {
  if (!user) return null;
  const facts = [
    ['Designation', user.designation], ['Department', user.department], ['Branch', user.branch], ['Seat No.', user.seatNo],
    ['Mobile', user.mobile], ['Email', user.email],
  ].filter(([, value]) => value);
  if (!facts.length) return null;
  return (
    <div className="tw:flex tw:flex-wrap tw:gap-x-6 tw:gap-y-1.5 tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-2.5 tw:py-1.5">
      {facts.map(([label, value]) => (
        <div key={label} className="tw:min-w-0">
          <div className="tw:text-[10px] tw:font-semibold tw:uppercase tw:text-muted-foreground">{label}</div>
          <div className="tw:break-words tw:text-entry tw:normal-case tw:text-foreground">{value}</div>
        </div>
      ))}
    </div>
  );
}

// the latest day any of these assets was given, for a reprinted handover slip
const lastGiven = (assets) => assets.map((asset) => asset.assignedDate).filter(Boolean).sort().pop();

/**
 * By Employee: who holds which assets. Picking an employee lists their assets, with a handover slip to reprint,
 * the exit clearance list to print when they leave, and Return All to take everything back into stock.
 */
export default function AssetEmployeeTab({ assets, onReturn, onChanged, mayEdit = true }) {
  const [search, setSearch] = useState('');
  // the answer of "Match old names": how many assets got their user, and the names no user answers to
  const [matched, setMatched] = useState(null);
  const [matching, setMatching] = useState(false);
  const unnamed = assets.filter((asset) => asset.status === 'ASSIGNED' && asset.assignedTo && !asset.assignedUserId).length;
  const matchOldNames = async () => {
    setMatching(true);
    try {
      const reply = await purchaseApi.linkAssetHolders();
      setMatched(reply);
      if (onChanged) onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not match the names');
    }
    setMatching(false);
  };
  const [picked, setPicked] = useState('');
  const holdings = useMemo(() => employeeHoldings(assets), [assets]);
  // the user list, for where each employee sits and how to reach him; the tab works without it
  const [users, setUsers] = useState([]);
  useEffect(() => { purchaseApi.assetEmployees().then(setUsers).catch(() => setUsers([])); }, []);
  const userOf = (row) => (row && row.userId ? users.find((user) => Number(user.id) === row.userId) : null);
  const columns = useMemo(() => employeeColumns(userOf), [users]);
  const needle = search.trim().toLowerCase();
  const shown = holdings.filter((row) => !needle || row.employee.toLowerCase().includes(needle) || row.departments.toLowerCase().includes(needle));
  const current = holdings.find((row) => row.key === picked);

  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3">
        <h3 className="tw:m-0 tw:text-sm tw:font-bold">ASSETS BY EMPLOYEE</h3>
        <Badge variant="info" className="tw:text-[11px]">{holdings.length} employee(s)</Badge>
        {unnamed > 0 && mayEdit && (
          <Button disabled={matching} title="Assets given out by a typed name get their user when the name is exactly one user's name. Nothing else is changed." onClick={matchOldNames}>
            <Link2 /> {matching ? 'Matching...' : `Match old names with users (${unnamed})`}
          </Button>
        )}
        <Field label="Search" layout="col" className="tw:ml-auto">
          <Input leftIcon={Search} data-allow-text="" className="tw:w-full tw:sm:w-[260px]" placeholder="Employee or department..."
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </Field>
      </div>
      <Card>
        <CardContent className="tw:p-3 tw:md:p-5">
          <DataTable columns={columns} rows={shown} rowKey="key" onRowClick={(row) => setPicked(row.key)}
            rowClassName={(row) => (row.key === picked ? 'tw:bg-primary/10' : '')}
            emptyText="No asset is assigned to an employee yet" className="tw:text-entry" />
        </CardContent>
      </Card>

      {matched && (
        <Modal open title="Old names matched with users" width={520} onClose={() => setMatched(null)}
          footer={<Button variant="default" className="tw:w-full" onClick={() => setMatched(null)}>OK</Button>}>
          <div className="tw:flex tw:flex-col tw:gap-2 tw:text-entry tw:normal-case">
            <p className="tw:m-0"><b>{matched.linked}</b> asset(s) are now in a user&apos;s name: the name written on them was exactly one user&apos;s name.</p>
            {matched.notFound.length > 0 ? (
              <>
                <p className="tw:m-0">These names are not a user&apos;s name (or two users share it). Give those assets again and choose the user from the list:</p>
                <ul className="tw:m-0 tw:max-h-[260px] tw:overflow-y-auto tw:pl-5">
                  {matched.notFound.map((row) => <li key={row.name}><b>{row.name}</b> - {row.assets} asset(s)</li>)}
                </ul>
              </>
            ) : <p className="tw:m-0 tw:text-success">Every asset that is given out is now in a user&apos;s name.</p>}
          </div>
        </Modal>
      )}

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
            <EmployeeCard user={userOf(current)} />
            <DataTable columns={HELD_COLUMNS} rows={current.assets} className="tw:text-entry" />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
