// The whole Admin Dashboard as one Excel file, one sheet per part.
import { ukDate } from '../PurchaseParts/purchaseFormat';

const day = (value) => (value ? ukDate(value) : '');

export async function dashboardToExcel(data) {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  const add = (name, rows) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: 'Nothing' }]), name);
  const { kpis, charts, todo, range } = data;
  add('Summary', [
    { Figure: 'Period', Value: `${day(range.from)} to ${day(range.to)}` },
    { Figure: 'Branch', Value: range.branch === 'ALL' ? 'All branches' : range.branch },
    { Figure: 'PO pending approval (count)', Value: kpis.pendingApproval.count },
    { Figure: 'PO pending approval (amount)', Value: kpis.pendingApproval.amount },
    { Figure: 'Approved POs (count)', Value: kpis.approved.count },
    { Figure: 'Approved POs (amount)', Value: kpis.approved.amount },
    { Figure: 'Approved POs, same dates last year', Value: kpis.approved.lastYear },
    { Figure: 'Approved this month', Value: kpis.thisMonth.amount },
    { Figure: 'GRN pending (lines)', Value: kpis.grnPending.lines },
    { Figure: 'GRN pending (amount)', Value: kpis.grnPending.amount },
    { Figure: 'Assets', Value: kpis.assets.total },
    { Figure: 'Assets assigned', Value: kpis.assets.assigned },
    { Figure: 'Assets in stock', Value: kpis.assets.inStock },
    { Figure: 'Assets under repair', Value: kpis.assets.underRepair },
    { Figure: 'Asset value', Value: kpis.assets.value },
    { Figure: 'Low stock items', Value: kpis.lowStock },
    { Figure: 'Consumables issued (period)', Value: kpis.consumables.issuedInRange },
    { Figure: 'Consumables issued this month', Value: kpis.consumables.issuedThisMonth },
    { Figure: 'Consumable stock value', Value: kpis.consumables.stockValue },
  ]);
  add('Monthly', charts.monthly.map((row) => ({ Month: row.month, 'This Period': row.current, 'Last Year': row.previous })));
  const ranked = (rows, title, valueTitle = 'Amount') => rows.map((row) => ({ [title]: row.name, [valueTitle]: row.value }));
  add('By Branch', ranked(charts.byBranch, 'Branch'));
  add('Top Vendors', ranked(charts.topVendors, 'Vendor'));
  add('By Department', ranked(charts.byDepartment, 'Department'));
  add('By Category', ranked(charts.byCategory, 'Category'));
  add('Consumables by Dept', ranked(charts.consumablesByDepartment, 'Department'));
  add('Assets by Category', ranked(charts.assetsByCategory, 'Category', 'Count'));
  add('Assets by Branch', ranked(charts.assetsByBranch, 'Branch', 'Count'));
  add('Waiting Approval', todo.waitingApproval.map((row) => ({ 'PO No': row.poNumber, Vendor: row.vendor, Branch: row.branch, Amount: row.amount, Since: day(row.since), Days: row.days })));
  add('GRN Pending', todo.grnPending.map((row) => ({ 'PO No': row.poNumber, Item: row.item, Qty: row.qty, Value: row.value, Branch: row.branch, Approved: day(row.approvedOn) })));
  add('Late Repairs', todo.overdueRepairs.map((row) => ({ Asset: row.assetTag, Name: row.assetName, Vendor: row.vendor, Expected: day(row.expectedDate), 'Days Late': row.days })));
  add('Low Stock', todo.lowStock.map((row) => ({ Item: row.name, Branch: row.branch, 'In Stock': row.balance, Minimum: row.minLevel, Unit: row.unit })));
  add('Warranties', todo.warranties.map((row) => ({ Asset: row.assetTag, Name: row.assetName, With: row.assignedTo || '', 'Warranty Till': day(row.warrantyExpiryDate), Days: row.days })));
  XLSX.writeFile(book, `Admin_Dashboard_${range.from}_to_${range.to}.xlsx`);
}
