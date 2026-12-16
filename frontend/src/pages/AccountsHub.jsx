// The Accounts page (/accounts-hub): title, breadcrumb, search and + New, then the screen picked in the navbar Accounts
// menu (?item=) - or the accounts dashboard when no screen is open.
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Plus, Save, RotateCcw, ArrowRightLeft, Lock, Unlock, ChevronRight, Building2, CalendarDays } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { cn } from '@/lib/utils';
import { askConfirm } from '@/components/common/askConfirm';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui';
import { useHoverOpen } from '@/components/AppHeader/useHoverOpen';
import { canOpen } from '../utils/permissions';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { ALL_ITEMS, hrefOf, QUICK } from './AccountsHubParts/menu';
import { fmtDate, lookup, Box, Btn, ActionBar, Field, Grid, Badge, LedgerPicker } from './AccountsHubParts/ui';
import { accountsApi } from './AccountsHubParts/accountsApi';
import VoucherDesk from './AccountsHubParts/VoucherDesk';
import VoucherEntryDesk, { ENTRY_SCREENS } from './AccountsHubParts/VoucherEntryDesk';
import PurchaseEntryDesk, { PURCHASE_ENTRY_SCREENS } from './AccountsHubParts/PurchaseEntryDesk';
import ExpenseListDesk, { EXPENSE_DESK } from './AccountsHubParts/ExpenseListDesk';
import RemittanceOnAccountDesk, { REMITTANCE_ON_ACCOUNT_DESK } from './AccountsHubParts/RemittanceOnAccountDesk';
import RemittanceClubbingDesk, { REMITTANCE_CLUBBING_DESK } from './AccountsHubParts/RemittanceClubbingDesk';
import Gstr2Desk, { GSTR2_DESK } from './AccountsHubParts/Gstr2Desk';
import CsrPostingDesk, { CSR_POSTING_DESK } from './AccountsHubParts/CsrPostingDesk';
import BankRecoDesk, { BANK_RECO_DESK } from './AccountsHubParts/BankRecoDesk';
import ChequeBookDesk, { CHEQUE_BOOK_DESK } from './AccountsHubParts/ChequeBookDesk';
import { BRANCH_ACCEPT_DESK, BRANCH_RAISE_DESK, BranchAcceptDesk, BranchRaiseDesk } from './AccountsHubParts/BranchTransferDesk';
import JobClosingDesk, { JOB_CLOSING_DESK } from './AccountsHubParts/JobClosingDesk';
import MonthClosingDesk, { MONTH_CLOSING_DESK } from './AccountsHubParts/MonthClosingDesk';
import TdsUpdationDesk, { TDS_UPDATION_DESK } from './AccountsHubParts/TdsUpdationDesk';
import ApprovalSystemDesk, { APPROVAL_SYSTEM_DESK } from './AccountsHubParts/ApprovalSystemDesk';
import CommandSearch from './AccountsHubParts/CommandSearch';
import AccountsDashboard from './AccountsHubParts/Dashboard';
import { GroupsScreen, LedgerScreen, TdsScreen, MapCsrScreen, DivisionMappingScreen } from './AccountsHubParts/MastersDesk';
import { MasterCrud, GstChargesScreen } from './AccountsHubParts/MastersDeskParts/sections/MasterCrud';
import { ReportView, LedgerReport } from './AccountsHubParts/ReportsDesk';
import { ChequeBooksScreen, JobClosingScreen, TdsPayableScreen, ApprovalsScreen, InterBranchScreen } from './AccountsHubParts/OtherDesk';
import { OutstandingScreen, CreditControlScreen, BankRecoScreen } from './AccountsHubParts/ControlDesk';
import GstInvoiceDesk, { ProvisionalSheetScreen } from './AccountsHubParts/GstInvoiceDesk';

// the top bar sets the branch and year a moment after the page opens; after this long the screen opens anyway
const SCOPE_WAIT_MS = 2500;

const isAllowed = (item) => canOpen(hrefOf(item).split('?')[0]);

const SIMPLE_VIEWS = {
  months: MonthClosing, merge: MergeAccount, groups: GroupsScreen, ledgers: LedgerScreen, tds: TdsScreen, mapcsr: MapCsrScreen, divisionmap: DivisionMappingScreen,
  ledgerrep: LedgerReport, cheques: ChequeBooksScreen, jobs: JobClosingScreen, tdspay: TdsPayableScreen,
  outstanding: OutstandingScreen, credit: CreditControlScreen, brs: BankRecoScreen, provsheet: ProvisionalSheetScreen,
};

function ScreenFor({ item }) {
  // Receipt, Payment and Journal are laid out as on iCAFFE: the search on top, the entry boxes under it
  if (ENTRY_SCREENS.includes(item.desk)) return <VoucherEntryDesk key={item.id} screen={item.desk} />;
  // the purchase bills too: the invoice, its Credit Note and Search as three tabs
  if (PURCHASE_ENTRY_SCREENS.includes(item.desk)) return <PurchaseEntryDesk key={item.id} screen={item.desk} />;
  if (item.desk === EXPENSE_DESK) return <ExpenseListDesk key={item.id} />;
  if (item.desk === REMITTANCE_ON_ACCOUNT_DESK) return <RemittanceOnAccountDesk key={item.id} />;
  if (item.desk === REMITTANCE_CLUBBING_DESK) return <RemittanceClubbingDesk key={item.id} />;
  if (item.desk === GSTR2_DESK) return <Gstr2Desk key={item.id} />;
  if (item.desk === CSR_POSTING_DESK) return <CsrPostingDesk key={item.id} />;
  if (item.desk === BANK_RECO_DESK) return <BankRecoDesk key={item.id} />;
  if (item.desk === CHEQUE_BOOK_DESK) return <ChequeBookDesk key={item.id} />;
  if (item.desk === BRANCH_RAISE_DESK) return <BranchRaiseDesk key={item.id} kind={item.kind} />;
  if (item.desk === BRANCH_ACCEPT_DESK) return <BranchAcceptDesk key={item.id} kind={item.kind} />;
  if (item.desk === JOB_CLOSING_DESK) return <JobClosingDesk key={item.id} />;
  if (item.desk === MONTH_CLOSING_DESK) return <MonthClosingDesk key={item.id} />;
  if (item.desk === TDS_UPDATION_DESK) return <TdsUpdationDesk key={item.id} />;
  if (item.desk === APPROVAL_SYSTEM_DESK) return <ApprovalSystemDesk key={item.id} />;
  if (item.desk) return <VoucherDesk key={item.id} desk={item.desk} section={item.section} />;
  if (item.master === 'gstcharges') return <GstChargesScreen key={item.id} />;
  if (item.master) return <MasterCrud key={item.id} kind={item.master} />;
  if (item.report) return <ReportView key={item.id} item={item} />;
  if (item.view === 'approvals') return <ApprovalsScreen key={item.id} startTab={item.id === 'approval' ? 'rules' : 'pending'} Rules={<MasterCrud kind="approvals" />} />;
  if (item.view === 'ib') return <InterBranchScreen key={item.id} startTab={item.id === 'ibraise' ? 'raise' : 'list'} />;
  if (item.view === 'gstinv') return <GstInvoiceDesk key={item.kind} kind={item.kind} />;
  const View = SIMPLE_VIEWS[item.view];
  return View ? <View /> : null;
}

const scopeKeyOf = ({ activeBranch, activeYear }) => {
  const branchKey = activeBranch ? (activeBranch.isAll ? 'ALL' : activeBranch.branchCode) || '' : '';
  return `${branchKey}|${activeYear?.id || ''}`;
};

// which branch and year the figures are from (changed in the top bar)
function ScopeBadges({ branch, year }) {
  const badgeClass = 'tw:inline-flex tw:items-center tw:gap-1.25 tw:rounded-full tw:border tw:px-2.5 tw:py-0.75 tw:text-[11.5px] tw:font-extrabold tw:tracking-[0.02em]';
  return (
    <>
      {branch && (
        <span
          title="Branch in scope (change it in the top bar)"
          className={cn(badgeClass, 'tw:ml-2.5', branch.isAll ? 'tw:border-amber-500 tw:bg-amber-100 tw:text-amber-800' : 'tw:border-transparent tw:bg-primary tw:text-primary-foreground')}
        >
          <Building2 className="tw:size-3" />{branch.isAll ? 'All branches' : branch.branchCode + ' - ' + branch.branchName}
        </span>
      )}
      {year && (
        <span title="Financial year in scope (change it in the top bar)" className={cn(badgeClass, 'tw:border-violet-300 tw:bg-violet-100 tw:text-violet-800')}>
          <CalendarDays className="tw:size-3" />FY {year.code || year.name}
        </span>
      )}
    </>
  );
}

export default function AccountsHub() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [searchOpen, setSearchOpen] = useState(false);
  const [scopeWaitOver, setScopeWaitOver] = useState(false);
  const active = ALL_ITEMS.find((item) => item.id === params.get('item')) || null;
  const activeBranch = useWorkspaceStore((state) => state.activeBranch);
  const activeYear = useWorkspaceStore((state) => state.activeYear);
  const scopeReady = scopeWaitOver || Boolean(activeBranch && activeYear);

  useEffect(() => {
    const timer = setTimeout(() => setScopeWaitOver(true), SCOPE_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const open = (item) => { if (item.route) navigate(item.route); else setParams({ item: item.id }); };
  const goHome = () => setParams({});
  const quickItems = QUICK.map((quick) => ALL_ITEMS.find((item) => item.id === quick.id)).filter((item) => item && isAllowed(item));
  const linkClass = 'tw:cursor-pointer tw:underline';

  return (
    <div className="tw:min-h-full tw:bg-page tw:px-2 tw:pt-1 tw:pb-2">
      <div className="tw:mb-1.5 tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-4">
        <div className="tw:min-w-0">
          <h1 onClick={goHome} className="tw:m-0 tw:cursor-pointer tw:text-[1.35rem] tw:leading-tight tw:font-extrabold tw:tracking-[-0.5px] tw:text-foreground">
            {active ? active.label : 'Accounts'}
          </h1>
          <p className="tw:mt-0.75 tw:mb-0 tw:flex tw:flex-wrap tw:items-center tw:gap-1.5 tw:text-[11.5px] tw:text-muted-foreground">
            {active ? (
              <>
                <span onClick={goHome} className={linkClass} title="Back to Accounts home">Accounts</span>
                <ChevronRight className="tw:size-3" />
                <span onClick={goHome} className={linkClass} title={'Back to ' + active.section.title}>{active.section.title}</span>
              </>
            ) : 'Books, vouchers, bills and reports in one place.'}
            <ScopeBadges branch={activeBranch} year={activeYear} />
          </p>
        </div>
        <div className="tw:flex tw:w-full tw:items-center tw:gap-2.5 tw:md:w-auto">
          <Button
            onClick={() => setSearchOpen(true)}
            className="tw:h-8 tw:min-w-0 tw:flex-1 tw:justify-start tw:gap-2 tw:rounded-lg tw:border-input tw:text-[13px] tw:font-normal tw:text-muted-foreground tw:md:w-[320px] tw:md:flex-none"
          >
            <Search className="tw:size-4" />
            <span className="tw:truncate">Search ledger, voucher or bill</span>
          </Button>
          <NewMenu items={quickItems} onPick={open} />
        </div>
      </div>

      <div className="tw:mb-3 tw:border-t tw:border-input" />

      {!scopeReady && active && <div className="tw:p-7.5 tw:text-center tw:text-[13px] tw:text-muted-foreground">Loading branch and year...</div>}
      {(scopeReady || !active) && (
        <div key={scopeKeyOf({ activeBranch, activeYear })}>
          {active ? <ScreenFor item={active} /> : <AccountsDashboard />}
        </div>
      )}
      <CommandSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

// "+ New" with the common entry screens, like the + New Job button on the main dashboard
function NewMenu({ items, onPick }) {
  const { open, setOpen, hoverProps } = useHoverOpen();
  if (!items.length) return null;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="default"
          size="lg"
          className="tw:px-4.5 tw:font-semibold"
          {...hoverProps}
          onPointerDown={(event) => { if (event.pointerType === 'mouse' && open) event.preventDefault(); }}
        >
          <Plus /> New
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="tw:min-w-[200px] tw:p-2" {...hoverProps}>
        {items.map((item) => <DropdownMenuItem key={item.id} onSelect={() => onPick(item)} className="tw:px-3 tw:py-2">{item.label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ------------------------------------------------------------------ month closing
function MonthClosing() {
  const [closing, setClosing] = useState(null);
  const [message, setMessage] = useState('');
  const load = async () => {
    try {
      setClosing(await accountsApi.hubMonths());
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  useEffect(() => { load(); }, []);

  const change = async (month, action) => {
    const closingMonth = action === 'close';
    const confirmed = await askConfirm({
      title: closingMonth ? 'Close month' : 'Re-open month',
      message: (closingMonth ? 'Close ' : 'Re-open ') + month.periodName + '?',
      note: closingMonth ? 'No voucher can be saved with a date in this month.' : undefined,
      okLabel: closingMonth ? 'Close month' : 'Re-open',
      tone: closingMonth ? 'danger' : 'warn',
    });
    if (!confirmed) return;
    try {
      await accountsApi.hubSetMonthState(month.month, action);
      setMessage((closingMonth ? 'Closed ' : 'Re-opened ') + month.periodName);
      load();
    } catch (error) {
      setMessage('Not changed: ' + errorMessage(error));
    }
  };

  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <Grid
        title={'Month Closing' + (closing?.fy ? ' - FY ' + (closing.fy.name || closing.fy.code) : '')}
        maxHeight="none"
        rows={closing ? closing.months : []}
        rowKey={(month) => month.month}
        cols={[
          { label: 'Month', render: (month) => <b>{month.periodName}</b> },
          { label: 'Vouchers', right: true, render: (month) => month.vouchers },
          { label: 'Status', render: (month) => (month.isClosed ? <Badge tone="bad">Closed</Badge> : <Badge tone="ok">Open</Badge>) },
          { label: 'Closed On', render: (month) => (month.isClosed ? fmtDate(month.closedOn) : '') },
          { label: 'Closed By', render: (month) => (month.isClosed ? month.closedBy || '' : '') },
          {
            label: 'Action',
            right: true,
            render: (month) => (month.isClosed
              ? <Btn small kind="clear" onClick={() => change(month, 'open')}><Unlock className="tw:size-3" /> Re-open</Btn>
              : <Btn small kind="danger" onClick={() => change(month, 'close')}><Lock className="tw:size-3" /> Close month</Btn>),
          },
        ]}
      />
      {message && <ActionBar note={message} />}
    </div>
  );
}

// ------------------------------------------------------------------ merge account
function MergeAccount() {
  const [ledgers, setLedgers] = useState([]);
  const [fromId, setFromId] = useState('');
  const [intoId, setIntoId] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    const loadLedgers = async () => setLedgers(await lookup('ledgers'));
    loadLedgers();
  }, []);
  const fromLedger = ledgers.find((ledger) => ledger.id === fromId);
  const intoLedger = ledgers.find((ledger) => ledger.id === intoId);

  const merge = async () => {
    if (!fromLedger) { setMessage('Enter Source Account Name'); return; }
    if (!intoLedger) { setMessage('Enter Target Account Name'); return; }
    if (fromLedger.id === intoLedger.id) { setMessage('Source and Target cannot be the same account'); return; }
    const confirmed = await askConfirm({
      title: 'Merge account',
      message: `All entries of "${fromLedger.name}" will move to "${intoLedger.name}" and "${fromLedger.name}" will be deleted. Continue?`,
      okLabel: 'Merge',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      const result = await accountsApi.hubMergeLedgers(fromLedger.id, intoLedger.id);
      setMessage(`Merged "${result.merged}" into "${result.into}"`);
      setLedgers(await lookup('ledgers', true));
    } catch (error) {
      setMessage('Not merged: ' + errorMessage(error));
    }
  };

  return (
    <div className="tw:flex tw:max-w-[900px] tw:flex-col tw:gap-2.5">
      <Box title="Merge Account" className="tw:bg-card">
        <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-2.5 tw:md:grid-cols-[1fr_auto_1fr]">
          <Field label="Source Account Name" required hint={fromLedger ? fromLedger.groupName : ' '}>
            <LedgerPicker id="mergeA" list={ledgers} value={fromId} onChange={(id) => setFromId(id || '')} />
          </Field>
          <ArrowRightLeft className="tw:mb-6 tw:hidden tw:size-4.5 tw:text-head tw:md:block" />
          <Field label="Target Account Name" required hint={intoLedger ? intoLedger.groupName : ' '}>
            <LedgerPicker id="mergeB" list={ledgers} value={intoId} onChange={(id) => setIntoId(id || '')} />
          </Field>
        </div>
      </Box>
      <ActionBar note={message}>
        <Btn kind="save" onClick={merge}><Save /> Save</Btn>
        <Btn kind="clear" onClick={() => { setFromId(''); setIntoId(''); setMessage(''); }}><RotateCcw /> Clear</Btn>
      </ActionBar>
    </div>
  );
}
