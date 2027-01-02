// The ICEGATE login that comes before a file is sent.
//
// ICEGATE answers a login it does not accept (a wrong or old API key) with no token. A file sent on with that empty
// token came back with only "The required authorization token is missing from the request headers", which says
// nothing about the API key. So a login without a token stops the sending here, and the operator is told what ICEGATE
// itself said about the login.

const API_KEY_ADVICE = 'Check the API key saved for this ICEGATE ID in Settings > ICEGATE';
const TRY_AGAIN_ADVICE = 'Try again in a little while';
// what the filing service puts as status when ICEGATE gave none
const STATUS_WHEN_NONE_GIVEN = 'Authenticated';
const LOGIN_STOP_STATUS = 502;

const text = (value) => String(value === null || value === undefined ? '' : value).trim();
const withoutEndDot = (value) => text(value).replace(/[.\s]+$/, '');
const nameOf = (loginId) => text(loginId) || 'this ICEGATE ID';

/** Why a login gave no token, in ICEGATE's own words where it gave any. */
export function noTokenReason(loginId, tokenData) {
  const answer = tokenData || {};
  const status = text(answer.status);
  const statusNote = status && status !== STATUS_WHEN_NONE_GIVEN ? ` (status ${status})` : '';
  const said = withoutEndDot(answer.message);
  return `ICEGATE gave no login token for ${nameOf(loginId)}${statusNote}${said ? ' - ICEGATE says: ' + said : ''}`;
}

/** Why the login call itself failed: { reason, answered } - answered says whether ICEGATE replied at all. */
export function loginErrorReason(loginId, error) {
  const response = error && error.response;
  if (!response) {
    const why = withoutEndDot(error && error.message) || 'no answer';
    return { reason: `ICEGATE could not be reached to log in as ${nameOf(loginId)}: ${why}`, answered: false };
  }
  const body = response.data && typeof response.data === 'object' ? response.data : {};
  const said = withoutEndDot(body.message || body.error || body.errorMessage || (error && error.message));
  return {
    reason: `ICEGATE refused the login of ${nameOf(loginId)} (HTTP ${response.status})${said ? ': ' + said : ''}`,
    answered: true,
  };
}

/** The sentence for the operator: the reason, that nothing went out (when a file was about to), and what to do. */
export function loginStopMessage(reason, advice, { sending = true } = {}) {
  return `${reason}.${sending ? ' Nothing was sent.' : ''}${advice ? ' ' + advice + '.' : ''}`;
}

/** What the operator is told when the login gave no token. */
export const noTokenMessage = (loginId, tokenData, options) =>
  loginStopMessage(noTokenReason(loginId, tokenData), API_KEY_ADVICE, options);

function loginStop(reason, advice, options) {
  const stop = new Error(loginStopMessage(reason, advice, options));
  stop.statusCode = LOGIN_STOP_STATUS;
  stop.reason = reason;
  return stop;
}

/**
 * The token a file is sent with - or an Error (statusCode 502, .reason for the job's log) when the login gave none.
 *
 *   config  the ICEGATE ID to log in as: { loginId, apiKey, ... }
 *   login   asks ICEGATE: (config) => { token, status, message } (getAuthToken of the filing service)
 *   options { sending }: false when nothing was about to be sent (the message then leaves "Nothing was sent" out)
 */
export async function tokenOrStop(config, login, options) {
  const loginId = config && config.loginId;
  if (!config || !text(config.apiKey)) {
    throw loginStop(`No API key is saved for ${nameOf(loginId)}`, 'Type it in Settings > ICEGATE', options);
  }
  let tokenData;
  try {
    tokenData = await login(config);
  } catch (error) {
    // an answer some other step already worded for the operator goes out as it is
    if (error && error.isOperational) throw error;
    const { reason, answered } = loginErrorReason(loginId, error);
    throw loginStop(reason, answered ? API_KEY_ADVICE : TRY_AGAIN_ADVICE, options);
  }
  if (!tokenData || !text(tokenData.token)) throw loginStop(noTokenReason(loginId, tokenData), API_KEY_ADVICE, options);
  return tokenData;
}
