// Month Closing: the boxes of Month Close and of the Closed Month List in the order of the iCAFFE page, and the
// columns of the list. A month is closed for the whole company here, so Scope has the one choice.

export const SCOPES = ['Company'];
export const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];
export const ALL = 'All';

/** Month Close: leaving Select Month empty means every month of the year. */
export const CLOSE_BOXES = [
  { key: 'scope', label: 'Scope', type: 'select', options: SCOPES, required: true }, { key: 'unit', label: 'Select Company Branch Division', type: 'shown' },
  { key: 'yearId', label: 'Financial Year', type: 'year', required: true }, { key: 'month', label: 'Select Month', type: 'select', options: MONTHS },
];
/** Closed Month List. */
export const LIST_BOXES = [
  { key: 'yearId', label: 'Financial Year', type: 'year', required: true }, { key: 'month', label: 'Select Month', type: 'select', options: [...MONTHS, ALL], required: true },
];
export const blankClose = (yearId) => ({ scope: SCOPES[0], yearId: yearId || '', month: '' });
export const blankList = (yearId) => ({ yearId: yearId || '', month: '' });

// the calendar month (1 - 12) of a month of the financial year by its name
const calendarMonthOf = (name) => ((MONTHS.indexOf(name) + 3) % 12) + 1;
/** The months of a year (as the server lists them, 2026-04 ... 2027-03) a name asks for; no name = all twelve. */
export const monthsNamed = (months, name) => (name && name !== ALL ? months.filter((month) => Number(String(month.month).slice(5, 7)) === calendarMonthOf(name)) : months);
export const monthNameOf = (month) => MONTHS[(Number(String(month.month).slice(5, 7)) + 8) % 12] + ' ' + String(month.month).slice(0, 4);

export const GRID_COLUMNS = [
  { key: 'year', label: 'Fin. Year' }, { key: 'monthName', label: 'Month' }, { key: 'branch', label: 'Branch' }, { key: 'division', label: 'Division' },
  { key: 'closedBy', label: 'ClosedBy' }, { key: 'closedOn', label: 'Closed Date', type: 'date' },
];
