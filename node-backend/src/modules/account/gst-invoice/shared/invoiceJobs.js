// The jobs an invoice bills, for the Job Closing check: its own job, or every docket of a bulk invoice.

const jobKey = (value) =>
  String(value || '')
    .toUpperCase()
    .trim();

// the dockets come as a list from the screen and as JSON text from a saved invoice
function docketsOf(invoice) {
  if (Array.isArray(invoice.dockets)) return invoice.dockets;
  try {
    const list = JSON.parse(invoice.dockets || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** The job numbers these invoices bill, each once and in capitals. */
export function jobsOfInvoices(...invoices) {
  const jobs = new Set();
  for (const invoice of invoices) {
    if (!invoice) continue;
    const isBulk = invoice.bulk === true || Number(invoice.bulk) > 0;
    for (const job of isBulk ? docketsOf(invoice) : [invoice.jobNo]) {
      if (jobKey(job)) jobs.add(jobKey(job));
    }
  }
  return [...jobs];
}
