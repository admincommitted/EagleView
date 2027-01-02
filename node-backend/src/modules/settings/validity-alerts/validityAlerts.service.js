// Validity Alerts (Settings > Validity Alerts): a list of dates that must not be missed - RoDTEP / RoSCTL, DSC, LUT,
// licences, bonds - told in the bell and by mail before they end. The list and the mail settings are kept in the
// settings table (AppSetting); what was already told is in the alert log, one line for each reminder of each date.
import { BadRequestError, NotFoundError } from '../../../core/http/index.js';
import { activeUsers, audienceOf, claimAlert, releaseAlert, ringBell, todayIst } from '../../../utils/common/alertAudience.js';
import * as settingsStore from '../../../utils/common/settingsStore.js';
import { sendMail } from '../../../utils/integrations/mailer.js';
import {
  FIRST_LIST, LIST_KEY, addressesOf, bellOf, dashDay, daysLeft, leftText, readLine, reminderDue, reminderKey, shippingBillWarnings, wrongAddresses,
} from './validityRules.js';

const KEYS = { list: LIST_KEY, mailOn: 'VALIDITY_MAIL_ON', mailTo: 'VALIDITY_MAIL_TO', last: 'VALIDITY_LAST_RUN' };
const MAX_LINES = 200;
const SETTINGS_PAGE = '/settings?tab=validity';

const badRequest = (message) => new BadRequestError(message, { body: { success: false, error: message } });
const parsed = (value, fallback) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

async function readSaved() {
  const saved = await settingsStore.getMany(Object.values(KEYS));
  const list = parsed(saved[KEYS.list], null);
  return {
    lines: Array.isArray(list) ? list : FIRST_LIST,
    mailOn: String(saved[KEYS.mailOn] ?? '1') !== '0',
    mailTo: saved[KEYS.mailTo] || '',
    last: parsed(saved[KEYS.last], null),
  };
}

// changes of the list are made one after the other: two people saving at once must not lose a line
let lastChange = Promise.resolve();
function changeList(change) {
  const run = lastChange.then(async () => {
    const { lines } = await readSaved();
    const next = change([...lines]);
    await settingsStore.setMany({ [KEYS.list]: JSON.stringify(next) });
  });
  lastChange = run.catch(() => {});
  return run;
}

/** Everything the screen shows; soonest date first, the switched-off lines last. */
export async function validityAlerts() {
  const { lines, mailOn, mailTo, last } = await readSaved();
  const today = todayIst();
  const shown = lines
    .map((line) => ({ ...line, daysLeft: daysLeft(line.validTill, today) }))
    .sort((one, other) => Number(other.isActive) - Number(one.isActive) || one.validTill.localeCompare(other.validTill) || one.name.localeCompare(other.name));
  return { success: true, lines: shown, mailOn, mailTo, last };
}

export async function recipientChoices() {
  const users = await activeUsers();
  return {
    success: true,
    users: users
      .map((user) => ({ id: user.id, name: user.fullName || user.username || user.email || `User ${user.id}`, department: user.department || '' }))
      .sort((one, other) => one.name.localeCompare(other.name)),
  };
}

export async function addLine(body, author) {
  const { line, problem } = readLine(body);
  if (problem) throw badRequest(problem);
  await changeList((lines) => {
    if (lines.length >= MAX_LINES) throw badRequest(`At most ${MAX_LINES} lines`);
    return [...lines, { ...line, changedBy: author, changedAt: new Date().toISOString() }];
  });
  return validityAlerts();
}

const indexOfLine = (lines, id) => {
  const index = lines.findIndex((line) => line.id === id);
  if (index < 0) throw new NotFoundError('This line is no longer in the list', { body: { success: false, error: 'This line is no longer in the list' } });
  return index;
};

export async function updateLine(id, body, author) {
  const { line, problem } = readLine(body, id);
  if (problem) throw badRequest(problem);
  await changeList((lines) => {
    lines[indexOfLine(lines, id)] = { ...line, changedBy: author, changedAt: new Date().toISOString() };
    return lines;
  });
  return validityAlerts();
}

export async function removeLine(id) {
  await changeList((lines) => {
    lines.splice(indexOfLine(lines, id), 1);
    return lines;
  });
  return validityAlerts();
}

export async function saveMailSettings(body = {}) {
  const wrong = wrongAddresses(body.mailTo);
  if (wrong.length) throw badRequest(`Not an e-mail id: ${wrong.join(', ')}`);
  await settingsStore.setMany({ [KEYS.mailOn]: body.mailOn === false ? '0' : '1', [KEYS.mailTo]: addressesOf(body.mailTo).join(', ') });
  return validityAlerts();
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));

function mailHtml(lines, today) {
  const cell = 'style="border:1px solid #999;padding:4px 8px;text-align:left;vertical-align:top"';
  const rows = lines.map((line) => {
    const note = [escapeHtml(line.note), line.link && `<a href="${escapeHtml(line.link)}">${escapeHtml(line.link)}</a>`].filter(Boolean).join('<br>');
    return `<tr><td ${cell}><b>${escapeHtml(line.name)}</b></td><td ${cell}><b>${dashDay(line.validTill)}</b></td><td ${cell}>${leftText(daysLeft(line.validTill, today))}</td><td ${cell}>${note || '-'}</td></tr>`;
  }).join('');
  return `<p>Dear Team,</p><p>The validity of the following is ending or has ended. Please renew it, or check whether it has been extended.</p>
<table style="border-collapse:collapse;font-family:Arial;font-size:13px"><tr style="background:#e9eef3"><th ${cell}>What</th><th ${cell}>Valid Till</th><th ${cell}>Status</th><th ${cell}>Note</th></tr>${rows}</table>
<p>After the renewal, enter the new date in EagleView: Settings &gt; Validity Alerts.</p><p style="color:#777;font-size:12px">This mail is sent by EagleView 360 (Validity Alerts).</p>`;
}

const mailSubject = (lines, today) => (lines.length === 1
  ? `Validity alert - ${lines[0].name}: ${dashDay(lines[0].validTill)} (${leftText(daysLeft(lines[0].validTill, today))})`
  : `Validity alert - ${lines.length} dates ending`);

// the lines with the same people to tell go in one mail
function mailBundles(lines, commonTo) {
  const bundles = new Map();
  lines.forEach((line) => {
    const to = addressesOf(`${commonTo}, ${line.mailTo}`).sort().join(', ');
    if (to) bundles.set(to, [...(bundles.get(to) || []), line]);
  });
  return bundles;
}

async function ringDueLines(app, due) {
  const rung = [];
  for (const { line, reminder } of due) {
    if (!line.groups.length && !line.userIds.length) continue;
    const users = await audienceOf(line);
    // nobody to tell yet (say the picked user has left): the reminder is not used up
    if (!users.length || !(await claimAlert(reminderKey(line, reminder, 'bell')))) continue;
    const isAdmin = (user) => String(user.role || '').toLowerCase() === 'admin';
    const count = await ringBell(app, users, { ...bellOf(line, todayIst()), linkOf: (user) => line.link || (isAdmin(user) ? SETTINGS_PAGE : null) });
    if (count) rung.push(line.name);
    else await releaseAlert(reminderKey(line, reminder, 'bell'));
  }
  return rung;
}

async function mailDueLines(due, commonTo, today) {
  const reminderOf = new Map(due.map(({ line, reminder }) => [line.id, reminder]));
  const mailed = [];
  const failed = [];
  for (const [to, lines] of mailBundles(due.map(({ line }) => line), commonTo)) {
    const claimed = [];
    for (const line of lines) if (await claimAlert(reminderKey(line, reminderOf.get(line.id), 'mail'))) claimed.push(line);
    if (!claimed.length) continue;
    try {
      await sendMail({ to, subject: mailSubject(claimed, today), html: mailHtml(claimed, today) });
      mailed.push(...claimed.map((line) => line.name));
    } catch (error) {
      for (const line of claimed) await releaseAlert(reminderKey(line, reminderOf.get(line.id), 'mail'));
      failed.push(`${claimed.map((line) => line.name).join(', ')} (${error.message})`);
    }
  }
  return { mailed, failed };
}

let running = false;

/** Tells what is due and not told yet. Safe to run many times a day: every reminder goes out once. */
export async function runValidityAlerts(app, by = 'Auto') {
  if (running) return { success: true, busy: true };
  running = true;
  try {
    const { lines, mailOn, mailTo } = await readSaved();
    const today = todayIst();
    const due = lines.map((line) => ({ line, reminder: reminderDue(line, today) })).filter(({ reminder }) => reminder !== null);
    const rung = await ringDueLines(app, due);
    const { mailed, failed } = mailOn ? await mailDueLines(due, mailTo, today) : { mailed: [], failed: [] };
    const last = { at: new Date().toISOString(), by, due: due.length, rung, mailed, failed };
    await settingsStore.setMany({ [KEYS.last]: JSON.stringify(last) });
    return { success: true, ...last };
  } finally {
    running = false;
  }
}

/** A test: the whole active list by mail to the addresses above, and one bell alert to the user who asked. */
export async function sendTest(app, user) {
  const { lines, mailTo } = await readSaved();
  const active = lines.filter((line) => line.isActive);
  if (!active.length) throw badRequest('Add a line to the list first');
  const today = todayIst();
  const alert = bellOf(active[0], today);
  const rung = await ringBell(app, [user], { ...alert, title: `[TEST] ${alert.title}`, sentBy: 'Validity Alerts', linkOf: () => active[0].link });
  const to = addressesOf(mailTo).join(', ');
  if (to) await sendMail({ to, subject: `[TEST] ${mailSubject(active, today)}`, html: mailHtml(active, today) });
  return { success: true, bell: rung > 0, mailedTo: to };
}

/**
 * What the Shipping Bill checks say about the dates of the list. Never stops the checks: when the list cannot be
 * read, the Shipping Bill is simply checked without it.
 */
export async function validityWarningsOf(cache01, sbDate) {
  try {
    const { lines } = await readSaved();
    return shippingBillWarnings(lines, cache01, sbDate || todayIst());
  } catch (error) {
    console.warn('[Validity alerts] not checked for this SB:', error.message);
    return [];
  }
}
