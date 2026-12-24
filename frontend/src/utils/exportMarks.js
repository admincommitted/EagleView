// Ready texts for the Marks & Numbers of a Shipping Bill (SB2 Details). They are only text for the officer and the
// checklist: RoDTEP and RoSCTL are claimed by the scheme and RoDTEP flag of each item, never by this box.

export const MARKS_LIMIT = 300;

/** keyword: how a text already in the box is recognised, also when it was typed a little differently */
export const MARKS_TEXTS = [
  { key: 'rodtep', label: 'RoDTEP', keyword: /\(RODTEP\)/i, text: 'WE INTEND TO CLAIM REWARDS UNDER REMISSION ON DUTY OR TAXES ON EXPORT PRODUCTS (RODTEP)' },
  { key: 'rosctl', label: 'RoSCTL', keyword: /\(ROSCTL\)/i, text: 'WE INTEND TO CLAIM BENEFITS / REWARDS UNDER REBATE OF STATE AND CENTRAL LEVIES AND TAXES (ROSCTL)' },
];

const PLAIN_CHARACTERS = { '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"', '\u2013': '-', '\u2014': '-', '\u00A0': ' ' };

/** Text pasted from Word or a mail has curly quotes and long dashes: the customs file gets the plain ones. */
export const plainMarks = (text) => String(text ?? '').replace(/[\u2018\u2019\u201C\u201D\u2013\u2014\u00A0]/g, (character) => PLAIN_CHARACTERS[character]);

export const hasMarksText = (marks, entry) => entry.keyword.test(marks || '');

const joined = (...parts) => parts.map((part) => part.trim()).filter(Boolean).join(', ');

/**
 * The marks with a ready text in front of what is there, after a ready text already in front. Answers null when the
 * box would then hold more than the Shipping Bill takes.
 */
export function addMarksText(marks, entry) {
  const now = plainMarks(marks).trim();
  if (hasMarksText(now, entry)) return now;
  const first = MARKS_TEXTS.find((other) => now.startsWith(other.text));
  const end = first ? first.text.length : 0;
  const next = joined(now.slice(0, end), entry.text, now.slice(end).replace(/^[\s,]+/, ''));
  return next.length > MARKS_LIMIT ? null : next;
}

/** The marks without a ready text; null when it was typed differently, so only the user can take it out. */
export function removeMarksText(marks, entry) {
  const now = plainMarks(marks);
  const at = now.indexOf(entry.text);
  if (at < 0) return null;
  return joined(now.slice(0, at).replace(/[\s,]+$/, ''), now.slice(at + entry.text.length).replace(/^[\s,]+/, ''));
}

/**
 * A claim written in the marks that no item makes; '' when they agree. claims = { rodtep, rosctl }: does any item of
 * the job claim it; null while the job has no items yet.
 */
export function marksProblem(marks, claims) {
  if (!claims) return '';
  const unclaimed = MARKS_TEXTS.filter((entry) => hasMarksText(marks, entry) && !claims[entry.key]);
  if (!unclaimed.length) return '';
  return `${unclaimed.map((entry) => entry.label).join(', ')} is written here but no item claims it - check the Items tab`;
}
