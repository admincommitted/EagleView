export const EXPORT_TAB_KEYS = ['dashboard', 'query', 'header', 'invoices', 'items', 'scheme', 'reports'];

// `missing`: the must-fill boxes of each tab that are still empty, by name (utils/exportMissingBoxes.js); the strip
// shows how many
export const exportEntryTabs = ({ invoiceCount, itemCount, missing = {} }) => [
  { key: 'dashboard', label: '0. Dashboard' },
  { key: 'query', label: 'Query / Search' },
  { key: 'header', label: '1. SB Header', missing: missing.header },
  { key: 'invoices', label: `2. Invoices (${invoiceCount})`, missing: missing.invoices },
  { key: 'items', label: `3. Items (${itemCount})`, missing: missing.items },
  { key: 'scheme', label: 'Scheme / DBK' },
  { key: 'reports', label: '4. Report / Checklist' },
];

// Tabs without a View right are hidden (Master > User Management > Shipping Bill (Export) forms).
export const isTabAllowed = (permissions, tabKey) => permissions.canOpen(`/export-entry#${tabKey}`);

// the Items / Invoices forms are dropped when their tab is left
export const TABS_WITH_FORMS = ['items', 'invoices'];
