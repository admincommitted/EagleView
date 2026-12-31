// How long each step of the server start took, for the log: a start that becomes slow shows where.
const steps = [];

const seconds = (milliseconds) => (milliseconds / 1000).toFixed(1);

/** Runs one step of the start and notes its time. */
export async function timedStep(name, work) {
  const startedAt = performance.now();
  try {
    return await work();
  } finally {
    steps.push({ name, took: performance.now() - startedAt });
  }
}

/** Notes the time from the start of the process till now, when the code has been loaded. */
export const noteCodeLoaded = () => steps.push({ name: 'loading the code', took: performance.now() });

/** "6.2 s (loading the code 2.4, tables 0.9, ...)": from the start of the process till now. */
export function startTimeText() {
  const parts = steps.map(({ name, took }) => `${name} ${seconds(took)}`);
  return `${seconds(performance.now())} s (${parts.join(', ')})`;
}
