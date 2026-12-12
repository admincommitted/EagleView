// Text that is longer than a field of the ICEGATE file takes.
//
// The builders cut such text to the length of the field, so the file always fits its schema. Left at that, the cut is
// silent: an address typed 48 characters long goes to customs as its first 35 and nobody is told. While a Shipping
// Bill is being built every cut is noted here, and the notes stay with the built file, where the checks pick them up
// and say what would be lost.
import { AsyncLocalStorage } from 'node:async_hooks';

// one list of notes per build: two Shipping Bills built at the same time never see each other's notes
const building = new AsyncLocalStorage();
const cutsOfFile = new WeakMap();

/** Called by the builder when it cuts a text: typed is the whole text, max the length the field takes. */
export function noteCut(typed, max, label = '') {
  const notes = building.getStore();
  if (notes && max > 0 && String(typed).length > max) notes.push({ typed: String(typed), max, label });
}

/** Runs build() and keeps the cuts noted meanwhile with the file it returns. */
export async function withCutLog(build) {
  const notes = [];
  const file = await building.run(notes, build);
  if (file && typeof file === 'object') cutsOfFile.set(file, notes);
  return file;
}

/** The cuts made while this file was built: [{ typed, max, label }] (empty for a file built without the log). */
export const cutsOf = (file) => (file && cutsOfFile.get(file)) || [];
