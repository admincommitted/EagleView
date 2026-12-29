// The words and colours of the Help Desk screens, and the small sums they show.

export const TYPE_OPTIONS = [{ value: 'IT', label: 'IT' }, { value: 'ADMIN', label: 'Admin' }];
export const PRIORITY_OPTIONS = [{ value: 'LOW', label: 'Low' }, { value: 'NORMAL', label: 'Normal' }, { value: 'URGENT', label: 'Urgent' }];
export const STATUS_FILTERS = [
  { value: 'ACTIVE', label: 'Not yet closed' }, { value: 'LIVE', label: 'Not yet resolved' }, { value: 'OPEN', label: 'Open' }, { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'WAITING', label: 'Waiting' }, { value: 'RESOLVED', label: 'Resolved' }, { value: 'CLOSED', label: 'Closed' }, { value: 'ALL', label: 'All' },
];
export const STATUS_TEXT = { OPEN: 'Open', IN_PROGRESS: 'In Progress', WAITING: 'Waiting', RESOLVED: 'Resolved', CLOSED: 'Closed' };
const STATUS_BADGE = { OPEN: 'info', IN_PROGRESS: 'warning', WAITING: 'neutral', RESOLVED: 'success', CLOSED: 'secondary' };
const PRIORITY_BADGE = { LOW: 'neutral', NORMAL: 'info', URGENT: 'danger' };
const LIVE = ['OPEN', 'IN_PROGRESS', 'WAITING'];
const OLD_AFTER_DAYS = 2;

export const statusBadge = (status) => STATUS_BADGE[status] || 'neutral';
export const priorityBadge = (priority) => PRIORITY_BADGE[priority] || 'neutral';
export const priorityText = (priority) => (PRIORITY_OPTIONS.find((option) => option.value === priority) || {}).label || priority;

/** "today", "1 day", "5 days" - how long a ticket has been waiting. */
export const ageText = (days) => (!days ? 'today' : `${days} day${days === 1 ? '' : 's'}`);

/**
 * What the button for a status change says. Closing and opening mean something else for a ticket that was resolved
 * (the owner's answer to "is it done?") than for one still being worked on.
 */
export function moveLabel(ticket, status) {
  if (status === 'IN_PROGRESS') return 'In Progress';
  if (status === 'WAITING') return 'Waiting';
  if (status === 'RESOLVED') return 'Resolved';
  if (status === 'CLOSED') return ticket.status === 'RESOLVED' ? 'Yes, it is done - Close' : 'Close (not needed)';
  if (status === 'OPEN') return ticket.status === 'RESOLVED' ? 'Not done - Open again' : 'Open again';
  return status;
}

/** What the note box asks for before this status change, or '' when the change needs no note. */
export function noteNeededFor(ticket, status) {
  if (status === 'RESOLVED') return 'Write what was done to resolve it';
  if (status === 'WAITING') return 'Write what the ticket is waiting for';
  if (status === 'OPEN') return 'Write why the ticket is opened again';
  return '';
}

/** The four cards above a list, from the rows it shows. */
export function cardsOf(rows) {
  const live = (rows || []).filter((ticket) => LIVE.includes(ticket.status));
  return {
    open: live.length,
    unassigned: live.filter((ticket) => !ticket.assignedToId).length,
    urgent: live.filter((ticket) => ticket.priority === 'URGENT').length,
    old: live.filter((ticket) => (ticket.ageDays || 0) >= OLD_AFTER_DAYS).length,
    late: live.filter((ticket) => (ticket.overdueHours || 0) > 0).length,
  };
}

/** "3 hours" below two days, "4 days" from there on - by how much a ticket is past its time. */
export const lateText = (hours) => (hours >= 48 ? `${Math.floor(hours / 24)} days` : `${hours} hour${hours === 1 ? '' : 's'}`);

const PO_TEXT_MAX = 500;

/**
 * What the Create PO form starts with when it is opened from a ticket: the ticket's branch, a category and a
 * priority that fit it, and remarks that name the ticket.
 */
export function poFormForTicket(ticket) {
  const about = [ticket.subject, ticket.assetTag && `ASSET ${ticket.assetTag}`].filter(Boolean).join(' - ');
  return {
    branch: ticket.branch || '',
    category: ticket.type === 'ADMIN' ? 'General Admin' : 'IT Assets',
    priority: ticket.priority === 'URGENT' ? 'Urgent' : 'Normal',
    justification: `FOR HELP DESK TICKET ${ticket.ticketNo}: ${about}`.slice(0, PO_TEXT_MAX),
  };
}

// 28/12/2026 03:10 PM, the same on every computer
export const dayAndTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return `${date.toLocaleDateString('en-GB')} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
};

export const EXCEL_HEADER = ['Sr No', 'Ticket No', 'Raised On', 'For', 'Category', 'Priority', 'Problem', 'Details', 'Status', 'Raised By', 'Department', 'Branch',
  'Given To', 'Asset', 'Waiting (days)', 'What Was Done', 'Resolved On', 'Closed On', 'Opened Again', 'Late By (hours)'];

/** One line of the Excel sheet for one ticket, a cell for every heading of EXCEL_HEADER. */
export const excelLine = (ticket, index) => [
  index + 1, ticket.ticketNo || '', dayAndTime(ticket.createdAt), ticket.type || '', ticket.categoryName || '', priorityText(ticket.priority), ticket.subject || '',
  ticket.description || '', STATUS_TEXT[ticket.status] || ticket.status, ticket.createdByName || '', ticket.department || '', ticket.branch || '',
  ticket.assignedToName || '', ticket.assetTag || '', ['RESOLVED', 'CLOSED'].includes(ticket.status) ? '' : ticket.ageDays || 0, ticket.resolution || '',
  dayAndTime(ticket.resolvedAt), dayAndTime(ticket.closedAt), ticket.reopenCount || 0, ticket.overdueHours || 0,
];

export const isImage = (url) => /\.(png|jpe?g|gif|webp|bmp)$/i.test(String(url || ''));

/** The categories of one type that can be picked, as options; `keepId` keeps a switched-off one a ticket still has. */
export const categoryOptions = (categories, type, keepId) =>
  (categories || [])
    .filter((category) => (!type || category.type === type) && (category.isActive || Number(category.id) === Number(keepId)))
    .map((category) => ({ value: String(category.id), label: category.name }));
