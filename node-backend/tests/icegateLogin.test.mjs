// The ICEGATE login before a file is sent: a login that gave no token stops the sending, and the operator reads what
// ICEGATE said - not "The required authorization token is missing from the request headers" after the file went out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginErrorReason, noTokenMessage, noTokenReason, tokenOrStop } from '../src/utils/customs/icegateLogin.js';

const config = { loginId: 'ABCDE1234', apiKey: 'a-key' };
const stopOf = async (promise) => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return null;
};

test('a login that gives a token hands it on as it is', async () => {
  const tokenData = { token: 'abc', status: 'SUCCESS', expiresAt: '2027-01-02T12:00:00Z' };
  let askedWith = null;
  const got = await tokenOrStop(config, async (asked) => {
    askedWith = asked;
    return tokenData;
  });
  assert.equal(got, tokenData);
  assert.equal(askedWith, config);
});

test('no token: the sending stops with what ICEGATE said about the login', async () => {
  const stop = await stopOf(
    tokenOrStop(config, async () => ({ token: '', status: 'FAILED', message: 'Invalid API Key.' })),
  );
  assert.equal(stop.statusCode, 502);
  assert.equal(
    stop.reason,
    'ICEGATE gave no login token for ABCDE1234 (status FAILED) - ICEGATE says: Invalid API Key',
  );
  assert.equal(
    stop.message,
    'ICEGATE gave no login token for ABCDE1234 (status FAILED) - ICEGATE says: Invalid API Key.' +
      ' Nothing was sent. Check the API key saved for this ICEGATE ID in Settings > ICEGATE.',
  );
});

test('no token and no word from ICEGATE: still stopped, without an invented reason', async () => {
  // "Authenticated" is only what the filing service fills in when ICEGATE gave no status
  const stop = await stopOf(tokenOrStop(config, async () => ({ token: '', status: 'Authenticated', message: '' })));
  assert.equal(stop.reason, 'ICEGATE gave no login token for ABCDE1234');
  assert.match(stop.message, /Nothing was sent\. Check the API key/);
  const blank = await stopOf(tokenOrStop(config, async () => ({ token: '   ' })));
  assert.equal(blank.reason, 'ICEGATE gave no login token for ABCDE1234');
  const nothing = await stopOf(tokenOrStop(config, async () => undefined));
  assert.equal(nothing.reason, 'ICEGATE gave no login token for ABCDE1234');
});

test('ICEGATE refuses the login call: its status and words are passed on', async () => {
  const refused = Object.assign(new Error('Request failed with status code 401'), {
    response: { status: 401, data: { message: 'Key is not valid' } },
  });
  const stop = await stopOf(
    tokenOrStop(config, async () => {
      throw refused;
    }),
  );
  assert.equal(stop.statusCode, 502);
  assert.equal(stop.reason, 'ICEGATE refused the login of ABCDE1234 (HTTP 401): Key is not valid');
  assert.match(stop.message, /Nothing was sent\. Check the API key saved for this ICEGATE ID in Settings > ICEGATE\.$/);
  // an answer that is not JSON: the error's own text is used
  const page = Object.assign(new Error('Request failed with status code 503'), {
    response: { status: 503, data: '<html>busy</html>' },
  });
  assert.equal(
    loginErrorReason('ABCDE1234', page).reason,
    'ICEGATE refused the login of ABCDE1234 (HTTP 503): Request failed with status code 503',
  );
});

test('ICEGATE does not answer: the operator is told to try again, not to change the key', async () => {
  const stop = await stopOf(
    tokenOrStop(config, async () => {
      throw new Error('timeout of 30000ms exceeded');
    }),
  );
  assert.equal(stop.reason, 'ICEGATE could not be reached to log in as ABCDE1234: timeout of 30000ms exceeded');
  assert.match(stop.message, /Nothing was sent\. Try again in a little while\.$/);
  assert.equal(/API key/.test(stop.message), false);
});

test('no API key saved: ICEGATE is not asked at all', async () => {
  let asked = false;
  const stop = await stopOf(
    tokenOrStop({ loginId: 'ABCDE1234', apiKey: '  ' }, async () => {
      asked = true;
      return { token: 'abc' };
    }),
  );
  assert.equal(asked, false);
  assert.equal(stop.message, 'No API key is saved for ABCDE1234. Nothing was sent. Type it in Settings > ICEGATE.');
});

test('a stop another step already worded for the operator goes out unchanged', async () => {
  const worded = Object.assign(new Error('Selected ICEGATE Profile not found.'), {
    isOperational: true,
    statusCode: 404,
  });
  const stop = await stopOf(
    tokenOrStop(config, async () => {
      throw worded;
    }),
  );
  assert.equal(stop, worded);
});

test('the Settings test says the same, without "Nothing was sent"', () => {
  assert.equal(
    noTokenMessage('ABCDE1234', { status: 'FAILED', message: 'Invalid API Key' }, { sending: false }),
    'ICEGATE gave no login token for ABCDE1234 (status FAILED) - ICEGATE says: Invalid API Key.' +
      ' Check the API key saved for this ICEGATE ID in Settings > ICEGATE.',
  );
  assert.equal(noTokenReason('', null), 'ICEGATE gave no login token for this ICEGATE ID');
});
