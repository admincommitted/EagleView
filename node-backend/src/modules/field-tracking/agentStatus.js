export const IN_TRANSIT = 'In Transit';
export const IDLE = 'Idle';
/** The duty has ended: the phone says so itself. */
export const OFFLINE = 'Offline';
/** On duty, but nothing comes from the phone: no internet, or it is switched off. Its positions come in later. */
export const NO_SIGNAL = 'No Signal';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The status of an agent whose phone is silent. No duty lasts a day, so after that he is Offline. */
export function silentStatus({ status, lastSeen }) {
  const isOnDuty = status === IN_TRANSIT || status === NO_SIGNAL;
  const isRecent = lastSeen && Date.now() - new Date(lastSeen).getTime() < DAY_MS;
  return isOnDuty && isRecent ? NO_SIGNAL : OFFLINE;
}

export const isReachable = ({ status }) => status !== OFFLINE && status !== NO_SIGNAL;
