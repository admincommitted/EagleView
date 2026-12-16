// The unit codes of the UQC master (Masters > UQC), for a check that wants a known unit - iCAFFE's "Enter valid Unit
// Code". It is masterCache's shared two-minute copy of the list, so asking again costs nothing. When the master
// cannot be read the answer is an empty set: the check then falls back to its plain rule instead of stopping a job.
import { getMaster } from './masterCache';
import { unitCodesOf } from './exportSchemeParts';

export async function loadUnitCodes() {
  try {
    const answer = await getMaster('/masters/uqcs');
    return unitCodesOf(Array.isArray(answer) ? answer : answer?.data);
  } catch {
    return new Set();
  }
}
