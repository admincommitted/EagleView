// The two Y / N boxes of an EOU row of a shipping bill: "Item values verified by examining officer" and "Sample
// forwarded". Y and N go as they were chosen. A box nobody filled in goes as a dot - that is how the office's own
// files carry it (iCAFFE jobs 32911 and 33323 of Dec-2026, in the flat file and in the ICEGATE JSON alike), next to
// the dots in the officer, division and seal boxes of the same row; a job whose boxes were chosen carries Y / N
// (job 33300: "...|.|Y|N").

/** 'Y', 'N', or '.' for a box that says neither. */
export function eouFlag(value) {
  const text = String(value ?? '')
    .trim()
    .toUpperCase();
  if (text.startsWith('Y')) return 'Y';
  if (text.startsWith('N')) return 'N';
  return '.';
}
