// The marks behind the "Exchange Rate" popup (components/ExchangeRateNotice.jsx).
// - Login leaves a mark in the tab: the popup shows once after every login.
// - The notification the user last pressed OK on is remembered in the browser: the popup also shows by itself the
//   first time the screen is opened after CBIC's next rates came into force, for someone who stays logged in.
// A browser that refuses storage simply shows no popup - none of this may ever hold up a login.

const LOGIN_MARK = 'ev_exchange_rate_notice';
const SEEN_KEY = 'ev_exchange_rate_seen';

const read = (store, key) => {
  try { return store.getItem(key) || ''; } catch { return ''; }
};
const write = (store, key, value) => {
  try { if (value) store.setItem(key, value); else store.removeItem(key); } catch { /* storage refused */ }
};

// one notification, one text: its number and the day it came into force
const nameOf = (master) => (master ? `${master.number}|${master.effective}` : '');

export const markExchangeNoticeDue = () => write(sessionStorage, LOGIN_MARK, '1');

/** Show it now? After a login, or when these rates were not yet acknowledged in this browser. */
export const isExchangeNoticeDue = (master) =>
  Boolean(master) && (read(sessionStorage, LOGIN_MARK) === '1' || read(localStorage, SEEN_KEY) !== nameOf(master));

export const markExchangeNoticeSeen = (master) => {
  write(sessionStorage, LOGIN_MARK, '');
  write(localStorage, SEEN_KEY, nameOf(master));
};
