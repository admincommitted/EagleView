// The documents of ONE export shipment as they reach the office by mail: the invoice / packing list as PDF, the same
// papers as Excel (read to text in the browser) and what the client wrote in the mail itself. Checked on real mails
// (26-Dec-2026): the AD code, the commission and the wording for Marks & Numbers are often only in the mail text, and
// some clients send Excel alone.

export const MAX_SHIPMENT_PDFS = 8;
const MAX_MAIL_TEXT = 20000;
const MAX_SHEET_TEXT = 40000;
const MAX_ALL_SHEETS_TEXT = 120000;

export const SHIPMENT_PROMPT = `You are an expert Indian Customs (ICEGATE) export documentation clerk.
You are given the papers of ONE export shipment: commercial invoice(s) and packing list(s) as PDF and / or as the text
of Excel sheets, and possibly the text of the client's mail.
Return ONLY a valid JSON object of this structure (no markdown, no comments):
{
  "exporter": { "name": "", "address": "the exporter's address as printed on the invoice, on one line", "pinCode": "6 digits", "iec": "10 characters", "gstin": "", "branchCode": "branch code / branch serial number if printed", "adCode": "7 digit AD code", "state": "", "district": "" },
  "consignee": { "name": "", "address": "", "country": "" },
  "buyer": { "name": "", "address": "" },
  "portOfLoading": "", "portOfDischarge": "", "finalDestination": "", "destinationCountry": "",
  "shipmentMode": "AIR or SEA, empty when the papers do not say",
  "packages": 0, "packageKind": "BOX, CARTON, PALLET ...", "grossWeightKg": 0, "netWeightKg": 0,
  "marks": "the exact wording the client asks to print in Marks & Numbers, else empty",
  "commissionPercent": 0,
  "igstStatus": "P when the supply is with payment of integrated tax, LUT when under bond / LUT, else empty",
  "endUse": "end use code such as GNX100 or GNX200 if printed, else empty",
  "claims": { "rodtep": false, "drawback": false, "rosctl": false },
  "invoices": [
    {
      "invoiceNo": "", "invoiceDate": "YYYY-MM-DD", "currency": "3 letters",
      "incoterm": "delivery terms as printed (FOB, CIF, C&F, EX-WORKS, DDP ...)",
      "totalValue": 0, "freight": 0, "insurance": 0, "paymentDays": 0,
      "taxableValueInr": 0, "igstAmountInr": 0,
      "items": [
        { "desc": "", "ritc": "8 digit HS / RITC code", "qty": 0, "unit": "", "unitPrice": 0, "amount": 0, "drawbackSerial": "" }
      ]
    }
  ],
  "notes": ["one short English line for every instruction of the mail or doubt the operator must see"]
}
Rules:
- One entry in "invoices" for every commercial invoice number. A packing list or a GST tax invoice (e-invoice) of the
  same number is the same invoice: take weights and packages from the packing list, taxableValueInr and igstAmountInr
  from the GST tax invoice, and nothing else from them.
- "totalValue" is the invoice total in the invoice currency as printed (for a DDP / CIF invoice the DDP / CIF total).
  Never use a "FOB Value" column for it.
- "freight" and "insurance" only when the papers print them (for example the totals of the columns "Freight Value"
  and "Insurance Value"); otherwise 0. Never work them out.
- An item with a part number: end its "desc" with " PN <part number>".
- What the mail text says (AD code, commission, declaration for Marks & Numbers) wins over the invoice.
- A value that is not in the papers stays empty or 0. Never guess an IEC, a code or a figure.`;

const clipped = (text, limit) => {
  const plain = String(text || '')
    .replace(/\r\n/g, '\n')
    .trim();
  return plain.length > limit ? `${plain.slice(0, limit)}\n[cut here - the text is longer]` : plain;
};

const sheetsOf = (value) => {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** The mail text and the Excel sheets as one block of text for the model; '' when there is neither. */
export function shipmentTextPart({ mailText, sheets } = {}) {
  const blocks = [];
  const mail = clipped(mailText, MAX_MAIL_TEXT);
  if (mail) blocks.push(`TEXT OF THE CLIENT'S MAIL:\n${mail}`);
  let room = MAX_ALL_SHEETS_TEXT;
  for (const sheet of sheetsOf(sheets)) {
    const text = clipped(sheet && sheet.text, Math.min(MAX_SHEET_TEXT, room));
    if (!text || room <= 0) continue;
    room -= text.length;
    blocks.push(
      `EXCEL FILE "${String((sheet && sheet.name) || 'sheet').slice(0, 120)}" (cells of a row are separated by " | "):\n${text}`,
    );
  }
  return blocks.join('\n\n');
}

const asObject = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

/** The model's answer in the agreed shape whatever it left out: always an "invoices" list and a "notes" list. */
export function tidyShipment(answer) {
  const data = asObject(answer);
  let invoices = Array.isArray(data.invoices) ? data.invoices.map(asObject) : [];
  // an answer in the older one-invoice shape (invoiceNo and items at the top)
  if (!invoices.length && (data.invoiceNo || Array.isArray(data.items))) {
    const { invoiceNo, invoiceDate, currency, incoterm, totalValue, freight, insurance, items } = data;
    invoices = [{ invoiceNo, invoiceDate, currency, incoterm, totalValue, freight, insurance, items }];
  }
  invoices = invoices.map((invoice) => ({
    ...invoice,
    items: Array.isArray(invoice.items) ? invoice.items.map(asObject) : [],
  }));
  return {
    ...data,
    exporter: asObject(data.exporter),
    consignee: asObject(data.consignee),
    buyer: asObject(data.buyer),
    claims: asObject(data.claims),
    invoices,
    notes: (Array.isArray(data.notes) ? data.notes : []).map((note) => String(note || '').trim()).filter(Boolean),
  };
}
