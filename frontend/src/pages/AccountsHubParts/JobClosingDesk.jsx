// Job Closing as iCAFFE lays it out: one page - search the jobs, tick them, and close or open them with a remark.
import { useJobClosing } from './JobClosingParts/hooks/useJobClosing';
import { JobClosingScreen } from './JobClosingParts/sections/JobClosingScreen';

export const JOB_CLOSING_DESK = 'jobclose';

export default function JobClosingDesk() {
  const form = useJobClosing();
  return <JobClosingScreen form={form} />;
}
