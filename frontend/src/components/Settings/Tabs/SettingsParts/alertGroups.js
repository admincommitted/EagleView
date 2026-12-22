// Who may be told by the alerts EagleView sends itself (the server: utils/common/alertAudience.js).
export const ALERT_GROUPS = [
  { value: 'ALL', label: 'Everyone' },
  { value: 'EXPORT', label: 'Export users' },
  { value: 'IMPORT', label: 'Import users' },
  { value: 'ACCOUNTS', label: 'Accounts users' },
  { value: 'ADMIN', label: 'Admins' },
];

export const groupLabel = (code) => ALERT_GROUPS.find((group) => group.value === code)?.label || code;
