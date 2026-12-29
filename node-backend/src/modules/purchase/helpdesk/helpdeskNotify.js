// Telling people about a ticket: the bell of EagleView always, and a mail too while the Help Desk mail is on
// (Help Desk > Categories & Settings). The mail goes through the SMTP of Settings > Email, like every other mail.
import { User } from '../../../models/index.js';
import { loadPerms } from '../../../middlewares/permissions.middleware.js';
import { activeUsers } from '../../../utils/common/alertAudience.js';
import { effective } from '../../../utils/common/moduleCatalog.js';
import { sendSystemAlert } from '../../../utils/common/notificationHelper.js';
import * as settingsStore from '../../../utils/common/settingsStore.js';
import { sendMail } from '../../../utils/integrations/mailer.js';
import { escapeHtml } from '../../../utils/mail/mailLayout.js';
import { STATUS_TEXT, autoCloseDaysOf, slaHoursOf, toldAbout } from './helpdeskRules.js';

export const RIGHTS_KEY = 'Help Desk';
const MAIL_KEY = 'helpdesk_mail_on';
const AUTO_CLOSE_KEY = 'helpdesk_auto_close_days';
const WHATSAPP_KEY = 'helpdesk_whatsapp_on';
const SLA_KEY = 'helpdesk_sla_hours';
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** The settings of the Help Desk: the mail switch and the days after which a resolved ticket closes by itself. */
export async function deskSettings() {
  const saved = await settingsStore.getMany([MAIL_KEY, AUTO_CLOSE_KEY, WHATSAPP_KEY, SLA_KEY]);
  return {
    mailOn: String(saved[MAIL_KEY] ?? 'true') !== 'false',
    // WhatsApp stays off until the incharge switches it on: it needs the company WhatsApp of Settings > WhatsApp
    whatsappOn: String(saved[WHATSAPP_KEY] ?? 'false') === 'true',
    autoCloseDays: autoCloseDaysOf(saved[AUTO_CLOSE_KEY]),
    slaHours: slaHoursOf(saved[SLA_KEY]),
  };
}

/** Saves the settings that were sent; one left out stays as it is. */
export async function saveDeskSettings(changes = {}) {
  const values = {};
  if (changes.mailOn != null)
    values[MAIL_KEY] = changes.mailOn === true || String(changes.mailOn) === 'true' ? 'true' : 'false';
  if (changes.autoCloseDays != null) values[AUTO_CLOSE_KEY] = String(autoCloseDaysOf(changes.autoCloseDays));
  if (changes.whatsappOn != null)
    values[WHATSAPP_KEY] = changes.whatsappOn === true || String(changes.whatsappOn) === 'true' ? 'true' : 'false';
  if (changes.slaHours != null) values[SLA_KEY] = JSON.stringify(slaHoursOf(changes.slaHours));
  if (Object.keys(values).length) await settingsStore.setMany(values);
  return deskSettings();
}

/** The incharges: admins and the users given the Edit right of Help Desk. Asked only when a category has no resolver. */
export async function inchargeIds() {
  const ids = [];
  for (const user of await activeUsers()) {
    if (
      String(user.role || '')
        .trim()
        .toLowerCase() === 'admin'
    ) {
      ids.push(user.id);
      continue;
    }
    const perms = await loadPerms(user.id);
    if (perms && effective(perms, RIGHTS_KEY).canEdit) ids.push(user.id);
  }
  return ids;
}

// the first line of the bell alert and the subject of the mail
function headlineOf(kind, ticket, actorName, toStatus, actorId) {
  if (kind === 'CREATED') return `New ${ticket.priority === 'URGENT' ? 'URGENT ' : ''}ticket from ${actorName}`;
  if (kind === 'AUTOCLOSED') return 'Closed by itself - nobody answered after it was resolved';
  if (kind === 'OVERDUE')
    return `LATE - still ${STATUS_TEXT[ticket.status] || ticket.status}, with ${ticket.assignedToName || 'nobody'}`;
  if (kind === 'PURCHASE') return 'A purchase request has been raised for this ticket';
  if (kind === 'MOVED') return `Moved to ${ticket.categoryName || 'another category'} by ${actorName}`;
  if (kind === 'ASSIGNED' && Number(ticket.assignedToId) === Number(actorId)) return `${actorName} took the ticket`;
  if (kind === 'ASSIGNED') return `Given to ${ticket.assignedToName || 'nobody'} by ${actorName}`;
  if (kind === 'COMMENT') return `${actorName} wrote on the ticket`;
  if (kind === 'STATUS' && toStatus === 'RESOLVED') return `Resolved by ${actorName} - please confirm`;
  if (kind === 'STATUS' && toStatus === 'OPEN') return `Opened again by ${actorName}`;
  if (kind === 'STATUS') return `${STATUS_TEXT[toStatus] || toStatus} - set by ${actorName}`;
  return `Changed by ${actorName}`;
}

const toneOf = (kind, ticket, toStatus) => {
  if (toStatus === 'RESOLVED' || toStatus === 'CLOSED') return 'success';
  if (kind === 'OVERDUE') return 'error';
  if (ticket.priority === 'URGENT' || toStatus === 'OPEN') return 'warning';
  return 'info';
};

function mailHtml(ticket, headline, note) {
  const row = (label, value) =>
    `<tr><td style="padding:3px 12px 3px 0;color:#555">${label}</td><td style="padding:3px 0"><b>${escapeHtml(value || '-')}</b></td></tr>`;
  return `<div style="font-family:Arial;font-size:13px;color:#222">
<p><b>${escapeHtml(ticket.ticketNo)}</b> - ${escapeHtml(headline)}</p>
<table style="border-collapse:collapse">${row('Subject', ticket.subject)}${row('Category', `${ticket.type} / ${ticket.categoryName || '-'}`)}
${row('Priority', ticket.priority)}${row('Status', STATUS_TEXT[ticket.status] || ticket.status)}${row('Raised by', ticket.createdByName)}
${row('Branch', ticket.branch)}${row('Given to', ticket.assignedToName || 'Not yet')}</table>
${note ? `<p style="border-left:3px solid #999;padding:4px 10px;white-space:pre-wrap">${escapeHtml(note)}</p>` : ''}
<p>Open EagleView 360 &gt; Other Modules &gt; Help Desk to see the ticket.</p>
<p style="color:#777">This mail is sent by EagleView 360 (Help Desk).</p></div>`;
}

/**
 * The same notice on WhatsApp, to the mobile number of each user (User Management). It goes through the company
 * WhatsApp of Settings > WhatsApp and is not waited for; a user without a number, or WhatsApp not being connected,
 * only leaves a line in the server log.
 */
function sendWhatsapp(userIds, text) {
  import('../../communication/whatsapp/whatsapp.service.js')
    .then(({ sendInternalMessage }) =>
      Promise.all(
        userIds.map((userId) =>
          sendInternalMessage({ userId, messageType: 'custom', data: { text } }).catch((error) =>
            console.warn(`[Help Desk] WhatsApp not sent to user ${userId}:`, error.message),
          ),
        ),
      ),
    )
    .catch((error) => console.warn('[Help Desk] WhatsApp not sent:', error.message));
}

/**
 * Tells the right people about what just happened on a ticket. It never fails the action itself: a bell or a
 * mail that could not go out is written to the server log and the ticket stays as saved.
 */
export async function tellAbout(app, { kind, ticket, actor, note = '', toStatus = '', resolverIds = [] }) {
  try {
    // the incharges are asked for only when they are told: a late ticket, or one nobody else looks after
    const needsIncharges = kind === 'OVERDUE' || !(resolverIds.length || ticket.assignedToId);
    const incharges = needsIncharges ? await inchargeIds() : [];
    const ids = toldAbout({ kind, ticket, actorId: actor.id, resolverIds, inchargeIds: incharges });
    if (!ids.length) return { told: 0 };
    const headline = headlineOf(kind, ticket, actor.name || 'someone', toStatus, actor.id);
    const message = [ticket.subject, note].filter(Boolean).join(' - ');
    const tone = toneOf(kind, ticket, toStatus);
    for (const userId of ids) {
      await sendSystemAlert(app, userId, `${ticket.ticketNo}: ${headline}`, message, tone, {
        sentBy: actor.name || 'Help Desk',
        link: `/helpdesk?ticket=${ticket.id}`,
      });
    }
    const settings = await deskSettings();
    if (settings.whatsappOn) sendWhatsapp(ids, `${ticket.ticketNo}: ${headline}\n${message}`);
    if (settings.mailOn) {
      const users = await User.findAll({ where: { id: ids }, attributes: ['id', 'email'], raw: true });
      const to = [
        ...new Set(users.map((user) => String(user.email || '').trim()).filter((email) => EMAIL.test(email))),
      ];
      if (to.length) {
        // not waited for: a slow mail server must not hold the screen
        sendMail({
          to: to.join(', '),
          subject: `[${ticket.ticketNo}] ${headline}: ${ticket.subject}`,
          html: mailHtml(ticket, headline, note),
        }).catch((error) => console.warn('[Help Desk] mail not sent:', error.message));
      }
    }
    return { told: ids.length };
  } catch (error) {
    console.warn('[Help Desk] could not tell about', ticket && ticket.ticketNo, '-', error.message);
    return { told: 0 };
  }
}
