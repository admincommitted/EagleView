import { useEffect, useState } from 'react';
import { exportEntryApi } from '../exportEntryApi';
import { HEARTBEAT_MS, SCREEN_ID } from './jobPresence';

// Tells the server that this screen has the job open - at once, then every half minute - and gives back who else has
// it open: [{ user, since, sameUser }]. When the job is left (another job, New Job, the page closed) the server is
// told; a screen that just disappears is forgotten by the server after a minute and a half.
// The warning is an extra: when the server cannot be asked, the screen works as before and shows nobody.
export function useJobPresence(jobId) {
  const [seen, setSeen] = useState({ jobId: null, others: [] });

  useEffect(() => {
    if (!jobId) return undefined;
    let left = false;
    const tell = async () => {
      try {
        const answer = await exportEntryApi.jobOpenHere(jobId, SCREEN_ID);
        if (!left) setSeen({ jobId, others: Array.isArray(answer?.others) ? answer.others : [] });
      } catch {
        // asked again at the next turn
      }
    };
    tell();
    const timer = setInterval(tell, HEARTBEAT_MS);
    return () => {
      left = true;
      clearInterval(timer);
      exportEntryApi.jobClosedHere(jobId, SCREEN_ID).catch(() => {});
    };
  }, [jobId]);

  return seen.jobId === jobId ? seen.others : [];
}
