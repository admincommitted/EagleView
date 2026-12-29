// How the e-Sanchit window starts a new supporting document. It opens filled in the way iCAFFE's Supporting Documents
// window does: the document is issued by the exporter, it is in the name of the consignee, it belongs to the invoice
// and its issue date is the invoice date. The operator changes whatever is different for the document in hand.

const text = (value) => String(value ?? '').trim();

/** The exporter of the job as a party of a document: IEC, name, the two address lines, city and PIN. */
export const exporterParty = (job) => ({
  Code: text(job?.shipperIec),
  Name: text(job?.shipperName),
  Address1: text(job?.shipperAddress1),
  Address2: text(job?.shipperAddress2),
  City: text(job?.shipperCity),
  Pin: text(job?.shipperPin),
});

/** The consignee of the job as a party of a document: name and the first two address lines, as iCAFFE takes them. */
export const consigneeParty = (job) => ({
  Code: '',
  Name: text(job?.consigneeName),
  Address1: text(job?.consigneeAddress1),
  Address2: text(job?.consigneeAddress2),
  City: '',
  Pin: '',
});

/** { issuerName: ..., issuerAddress1: ... } for prefix 'issuer'; the same for 'beneficiary'. */
export const partyAs = (prefix, party) => Object.fromEntries(Object.entries(party).map(([part, value]) => [prefix + part, value]));

/** The invoice an item belongs to: Inv Sr 1 is the first invoice of the job. */
export function invoiceOfItem(job, invSr) {
  const invoices = Array.isArray(job?.invoices) ? job.invoices : [];
  const serial = parseInt(invSr, 10) || 1;
  return invoices[serial - 1] || null;
}

/**
 * What a new document starts with. invoiceDate: the date of the invoice of the item the window was opened from
 * ('' when the item has no invoice yet - the issue date is then left for the operator).
 */
export function newDocumentDefaults(job, invoiceDate) {
  return {
    ...partyAs('issuer', exporterParty(job)),
    ...partyAs('beneficiary', consigneeParty(job)),
    placeOfIssue: text(job?.shipperCity),
    docFor: 'Invoice',
    issueDate: text(invoiceDate),
  };
}
