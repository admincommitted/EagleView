// What the e-Sanchit window would lose if it were closed right now: documents added, changed or taken out since it
// opened, and a document typed in the form that was never added to the list. Cancel, the cross and Esc ask with this.

const text = (value) => String(value ?? '').trim();
const listOf = (value) => (Array.isArray(value) ? value : []);
// a picked PDF is a File, which has no text of its own: its name stands for it
const fileNameOf = (file) => (file && typeof file === 'object' ? text(file.name) : text(file));

/** The list as one text, kept when the window opens and compared when it is closed. */
export const documentListKey = (rows) => JSON.stringify(listOf(rows).map((row) => ({ ...row, file: fileNameOf(row && row.file) })));

/** '' when closing loses nothing, else the sentence to ask with. */
export function unkeptDocumentsMessage(openedKey, rows, form) {
  const listChanged = documentListKey(rows) !== openedKey;
  const typed = Boolean(form && (text(form.irn) || text(form.docCode) || form.file));
  if (listChanged && typed) return 'The list of documents was changed, and the document typed in the form is not added yet.';
  if (listChanged) return 'The list of documents was changed and is not kept yet.';
  if (typed) return 'The document typed in the form is not added to the list yet.';
  return '';
}
