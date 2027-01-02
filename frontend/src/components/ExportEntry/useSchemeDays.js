import { useEffect, useState } from 'react';
import { exportEntryApi } from './exportEntryApi';

// One answer serves every part of the Export screen for two minutes; a date changed in Settings > Validity Alerts is
// seen after that without loading the page again.
const FRESH_MS = 2 * 60 * 1000;
// the item form waits for this answer before it makes its SW Info rows: a server that does not answer must not keep
// it waiting for ever
const PATIENCE_MS = 8000;
let kept = { at: 0, ask: null };
const noAnswerAfter = (ms) =>
  new Promise((resolve) => {
    setTimeout(() => resolve(null), ms);
  });

/** { today, rodtepTill } from the server; null when it could not be read (the screen then goes on as before). */
export function askSchemeDays(now = Date.now()) {
  if (!kept.ask || now - kept.at > FRESH_MS) {
    const answered = exportEntryApi
      .schemeDays()
      .then((answer) =>
        answer && answer.success ? { today: answer.today || '', rodtepTill: answer.rodtepTill || '' } : null,
      )
      .catch(() => null);
    const ask = Promise.race([answered, noAnswerAfter(PATIENCE_MS)]);
    kept = { at: now, ask };
    // an answer that did not come is asked for again the next time
    ask.then((days) => {
      if (!days && kept.ask === ask) kept = { at: 0, ask: null };
    });
  }
  return kept.ask;
}

/**
 * Today in India and the last day of RoDTEP, for the rules in utils/rodtepDue.js: undefined until the server has
 * answered, null when it could not be read, else { today, rodtepTill }.
 */
export default function useSchemeDays() {
  const [days, setDays] = useState(undefined);
  useEffect(() => {
    let isOpen = true;
    askSchemeDays().then((answer) => {
      if (isOpen) setDays(answer);
    });
    return () => {
      isOpen = false;
    };
  }, []);
  return days;
}
