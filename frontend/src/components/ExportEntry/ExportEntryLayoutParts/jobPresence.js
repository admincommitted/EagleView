// "Somebody else has this job open": this browser tab's own id for the server's list of open jobs
// (node-backend/src/utils/customs/jobPresence.js) and the words the warning is said in.

const ID_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const ID_LENGTH = 20;

function makeScreenId() {
  const numbers = new Uint32Array(ID_LENGTH);
  // getRandomValues is there on a plain http page too (randomUUID is not)
  if (globalThis.crypto && globalThis.crypto.getRandomValues) globalThis.crypto.getRandomValues(numbers);
  else for (let index = 0; index < ID_LENGTH; index += 1) numbers[index] = Math.floor(Math.random() * 2 ** 32);
  return Array.from(numbers, (number) => ID_LETTERS[number % ID_LETTERS.length]).join('');
}

/** The id of this browser tab: a new one every time the page is loaded. */
export const SCREEN_ID = makeScreenId();
/** How often an open screen says again that it has the job open (the server forgets it after 90 seconds). */
export const HEARTBEAT_MS = 30 * 1000;

/** "7:50 pm" of a time the server gave; '' when it is not a time. */
export function clockOf(since) {
  const time = new Date(since);
  if (Number.isNaN(time.getTime())) return '';
  const hours = time.getHours();
  return `${hours % 12 || 12}:${String(time.getMinutes()).padStart(2, '0')} ${hours < 12 ? 'am' : 'pm'}`;
}

const nameOf = (other) => (other.sameUser ? 'you, in another window' : String(other.user || 'another user'));

/** "DOCS (since 7:50 pm), you, in another window (since 8:02 pm)" */
export function openElsewhereText(others) {
  return (others || [])
    .map((other) => `${nameOf(other)}${clockOf(other.since) ? ` (since ${clockOf(other.since)})` : ''}`)
    .join(', ');
}

/** The short form for the mark on the job line and in the job list: "DOCS, ADMIN". */
export function openElsewhereNames(others) {
  return [
    ...new Set((others || []).map((other) => (other.sameUser ? 'YOU (OTHER WINDOW)' : nameOf(other).toUpperCase()))),
  ].join(', ');
}

/** The question asked before a job that is open elsewhere opens here (askConfirm options). */
export function openWarning(jobNo, others) {
  return {
    title: 'This job is open on another screen',
    message: `Job ${jobNo || ''} is open now: ${openElsewhereText(others)}.`.replace('Job  is', 'This job is'),
    note:
      'Open anyway: both screens can change the job - whoever saves second is refused and has to make the changes again.\n' +
      'Do not open: the job stays closed here. Ask the other person to finish and close it first.',
    okLabel: 'Open anyway',
    cancelLabel: 'Do not open',
  };
}

/** The jobs of a list with who has them open: each row gets openBy ("DOCS") and openByText ("DOCS (since 7:50 pm)"). */
export function withOpenBy(rows, openJobs) {
  const open = openJobs && typeof openJobs === 'object' ? openJobs : {};
  return (rows || []).map((row) => {
    const others = open[String(row.id)];
    return Array.isArray(others) && others.length
      ? { ...row, openBy: openElsewhereNames(others), openByText: openElsewhereText(others) }
      : row;
  });
}
