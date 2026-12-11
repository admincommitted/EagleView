// The page a signed e-mail / WhatsApp link opens. Opening a link is a GET, and a GET must change nothing: mail
// scanners, link previews (WhatsApp, Outlook Safe Links) and antivirus open every link in a message by themselves, so
// a link that acted on GET could approve without anybody pressing it. The page asks, and its button POSTs the same
// signed link back - only that POST does the work.

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

const DANGER_COLOUR = '#dc2626';
const OK_COLOUR = '#16a34a';

/**
 * heading: e.g. "Approve Purchase Order PO/25/001?"; lines: plain-text detail lines; buttonLabel: e.g. "Yes, approve";
 * danger: red button (reject). The form has no action, so it posts to the address the page was opened with.
 */
export function linkConfirmPage({ heading, lines = [], buttonLabel, danger = false }) {
  const colour = danger ? DANGER_COLOUR : OK_COLOUR;
  const detail = lines
    .filter(Boolean)
    .map((line) => `<p style="font-size:15px;color:#333;margin:6px 0">${escapeHtml(line)}</p>`)
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(heading)}</title></head>
<body style="font-family:Arial,sans-serif;text-align:center;padding:50px 16px;background:#f3f4f6">
<div style="background:#fff;display:inline-block;padding:36px 44px;border-radius:14px;box-shadow:0 10px 25px rgba(0,0,0,.08);max-width:520px">
<h1 style="font-size:22px;color:#0f172a;margin:0 0 14px">${escapeHtml(heading)}</h1>
${detail}
<form method="post" style="margin-top:26px">
<button type="submit" style="background:${colour};color:#fff;border:0;border-radius:8px;padding:14px 34px;font-size:17px;font-weight:bold;cursor:pointer">${escapeHtml(buttonLabel)}</button>
</form>
<p style="color:#888;margin-top:22px;font-size:13px">Nothing is changed until you press the button. To leave it as it is, just close this window.</p>
</div></body></html>`;
}
