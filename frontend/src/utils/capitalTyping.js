// What is typed on the Shipping Bill screens is kept in capitals. The screen has always shown every box in capitals,
// but the value behind it stayed as typed, so a description typed in small letters was saved - and filed - in small
// letters. Put on the top element of a tab as onChangeCapture: it turns the text into capitals before the box's own
// handler reads it, so the value kept is the one the screen shows.
//
// Left as typed: boxes that are not plain text (a PIN, a date, a number, a tick) and anything inside an element marked
// data-keep-case (for a box that must take small letters, should one ever be needed).

const TEXT_TYPES = ['text', ''];

export function capitalsWhileTyping(event) {
  const box = event?.target;
  const tag = String(box?.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return;
  if (tag === 'INPUT' && !TEXT_TYPES.includes(String(box.type || '').toLowerCase())) return;
  if (box.closest?.('[data-keep-case]')) return;
  const typed = String(box.value ?? '');
  const capitals = typed.toUpperCase();
  if (capitals === typed) return;
  // the cursor stays where it was: text typed in the middle of a box must not send it to the end
  const { selectionStart, selectionEnd } = box;
  box.value = capitals;
  if (capitals.length === typed.length && typeof selectionStart === 'number') box.setSelectionRange?.(selectionStart, selectionEnd);
}
