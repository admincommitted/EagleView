// The documents of ONE export shipment as they reach the office by mail: the invoice / packing list as PDF, the same
// papers as Excel (read to text in the browser) and what the client wrote in the mail itself. Checked on real mails
// (26-Dec-2026): the AD code, the commission and the wording for Marks & Numbers are often only in the mail text, and
// some clients send Excel alone.

export const MAX_SHIPMENT_PDFS = 8;
const MAX_MAIL_TEXT = 20000;
const MAX_SHEET_TEXT = 40000;
const MAX_ALL_SHEETS_TEXT = 120000;
const MAX_RULES_TEXT = 4000;

export const SHIPMENT_PROMPT = `You are an expert Indian Customs (ICEGATE) export documentation clerk.
You are given the papers of ONE export shipment: commercial invoice(s) and packing list(s) as PDF and / or as the text
of Excel sheets, and possibly the text of the client's mail.
Return ONLY a valid JSON object of this structure (no markdown, no comments). Inside a text value write a double quote - the inch mark of 1/2" too - as \\" so that the JSON stays valid:
{
  "exporter": { "name": "", "address": "the exporter's address as printed on the invoice, on one line", "pinCode": "6 digits", "iec": "10 characters", "gstin": "", "pan": "the exporter's PAN (10 characters) if printed", "branchCode": "branch code / branch serial number if printed", "adCode": "7 digit AD code", "state": "", "district": "the revenue district the exporter's address lies in, see the rule below" },
  "consignee": { "name": "", "afterName": "words the client asks to print after the consignee's name, else empty", "address": "", "country": "" },
  "buyer": { "name": "", "address": "" },
  "portOfLoading": "", "portOfDischarge": "", "finalDestination": "", "destinationCountry": "",
  "shipmentMode": "AIR or SEA, empty when the papers do not say",
  "packages": 0, "packageKind": "BOX, CARTON, PALLET ...", "grossWeightKg": 0, "netWeightKg": 0,
  "marks": "the declaration the client wants printed in Marks & Numbers and nothing else - see the rules; else empty",
  "commissionPercent": 0,
  "igstStatus": "P when the supply is with payment of integrated tax, LUT when under bond / LUT, else empty",
  "endUse": "ICEGATE end use code of the goods, see the rules", "endUseReason": "one short line: why this code",
  "isEou": false, "isReExport": false,
  "isNfei": false, "nfeiReason": "the words of the papers that say so, else empty",
  "tradeBenefit": "the trade benefit / preferential trade code the invoice prints (NCPTI, ...), else empty",
  "originDeclaration": "a declaration of preferential origin the invoice prints, in a few words with its number (REX no ..., GSP, the trade agreement it names), else empty",
  "manufacturer": { "name": "", "address": "", "gstin": "" },
  "containers": [{ "containerNo": "", "sealNo": "", "size": "20 or 40" }],
  "claims": { "rodtep": false, "drawback": false, "rosctl": false },
  "invoices": [
    {
      "invoiceNo": "", "invoiceDate": "YYYY-MM-DD", "currency": "3 letters",
      "incoterm": "delivery terms as printed (FOB, CIF, C&F, EX-WORKS, DDP ...)",
      "totalValue": 0, "gstAmount": 0, "freight": 0, "freightCurrency": "", "insurance": 0, "insuranceCurrency": "",
      "commissionAmount": 0, "contractNo": "the buyer's order / contract number if printed", "paymentDays": 0,
      "paymentTerms": "the payment terms as printed on the invoice or asked for in the mail, else empty",
      "paymentNature": "AP, LC, DA or DP - see the rules; empty when the papers do not say",
      "taxableValueInr": 0, "igstAmountInr": 0,
      "addedCharges": [{ "label": "as printed, e.g. Service Charge", "amount": 0 }],
      "deductions": [{ "label": "as printed, e.g. Less Imported Frames", "amount": 0 }],
      "consignee": { "name": "", "afterName": "", "address": "", "country": "" }, "buyer": { "name": "", "address": "" },
      "portOfDischarge": "", "finalDestination": "", "destinationCountry": "",
      "packages": 0, "packageKind": "", "grossWeightKg": 0, "netWeightKg": 0, "commissionPercent": 0,
      "notes": ["a doubt or instruction that is about THIS invoice only"],
      "papers": [{ "file": "the name of the file, as given in the line FILE n above it", "kind": "commercial invoice, packing list, GST tax invoice, SLI, annexure, declaration ..." }],
      "items": [
        { "desc": "", "ritc": "8 digit HS / RITC code", "qty": 0, "unit": "", "unitPrice": 0, "amount": 0, "igstRate": 0, "netWeightKg": 0, "drawbackSerial": "" }
      ]
    }
  ],
  "otherPapers": [{ "file": "a file that belongs to no invoice of the exporter", "kind": "purchase bill, e-way bill, checklist, other ..." }],
  "notes": ["one short English line for every doubt, and for every instruction of the mail that changes a box of the shipping bill"],
  "otherInstructions": ["one short English line for every other instruction of the mail: courier account, pick-up, transport, billing ..."]
}
Rules:
- One entry in "invoices" for every commercial invoice number. A packing list or a GST tax invoice (e-invoice) of the
  same number is the same invoice: take weights and packages from the packing list, taxableValueInr and igstAmountInr
  from the GST tax invoice, and nothing else from them - but for an item's HS code, as said in the next rule.
- The buyer's invoice and the GST tax invoice of the SAME goods (same consignee, same items and value) sometimes
  carry two different numbers. That is one invoice, not two: "invoiceNo" and "invoiceDate" are then those of the GST
  tax invoice - the number declared to GST, which the declarations of the shipment cite and the office files - and
  everything else is read as usual. Add a note to that invoice naming both numbers and saying which one was taken.
- An item's "ritc" is the 8 digit code of the commercial invoice. When the GST tax invoice prints another 8 digit
  HSN for the same goods, take the code of the GST tax invoice (it is the one declared to GST and the one the office
  files) and add a note to that invoice naming both codes.
- "totalValue" is the value of the goods in the invoice currency BEFORE any GST / IGST / tax (for a DDP / CIF invoice
  the DDP / CIF total before tax). Never use a "FOB Value" column for it, and never a "Grand Total" / "Total Invoice
  Value" that has tax added: on an invoice with IGST the total to take is the taxable value.
- Amounts printed between the items and the invoice total that are not freight, insurance or tax: a line that is added
  (service charge, packing, handling) goes into "addedCharges", a line that is taken off ("Less ...") into
  "deductions". The items keep the amounts printed on their own lines and "totalValue" stays the final total, so that
  items + addedCharges - deductions = totalValue. Never spread such a line over the items.
- "gstAmount" is the GST / IGST printed on that invoice, in the invoice currency; 0 when no tax is printed.
- An item's "amount" is its line value before tax.
- "freight" and "insurance" only when the papers print them (for example the totals of the columns "Freight Value"
  and "Insurance Value"); otherwise 0. Never work them out.
- Every invoice becomes its own shipping bill. With more than one invoice, fill the consignee, buyer, port of
  discharge, destination, packages, weights and commission INSIDE each invoice, from that invoice's own papers; the
  same boxes at the top are only for what is the same for every invoice. Never leave them empty because the invoices
  differ.
- A note about one invoice goes into that invoice's "notes" and starts with its invoice number; the "notes" at the top
  are only for what concerns every invoice.
- "endUse" is always given, by the first of these that fits, and "endUseReason" says which:
  1. a code printed on the papers or asked for in the mail (GNX100, GNX200 ...);
  2. goods that go back or are re-exported (imported goods sent out again, repair and return, rejected goods): GNX600;
  3. the papers or the mail say in words what the goods are for - for manufacture, for actual use, for further
     processing or assembly by the buyer: GNX200. That the exporter is a manufacturer, an EOU or made the goods
     itself says nothing about their use, and neither does the kind of goods (parts, components): these are rule 5;
  4. goods for an exhibition or display: GNX700; samples for research and development: GNX810;
  5. anything else - finished goods for sale: GNX100.
- "isEou" is true when the papers say the export is made from an EOU (100% EOU unit). "isReExport" is true for
  rule 2 above.
- An item with a part number: end its "desc" with " PN <part number>".
- A description the invoice prints once above its items as what they all are (for example "(DIESEL ENGINE PARTS -
  METAL PIPE ASSY.)") belongs to every item under it: start each "desc" with it, then " - ", then the item's own name.
- "netWeightKg" of an item is its own net weight in kg, from the packing list or the invoice; an item packed in
  several rows gets the sum of its rows. 0 when the papers give no weight item by item - never share out the total.
- "drawbackSerial" is the drawback serial as Customs lists it, with its letter: papers that print the letter apart
  ("DBK Sl. No. 840999 & Group - B") mean 840999B. Without any letter on the papers give the number alone.
- A tax or registration number the invoice prints with the consignee's address (EIN, VAT no, tax id) stays in that
  "address", as its last part and as printed. A remitter the invoice names with the buyer goes at the end of the
  buyer's "address" as "REMITTER: <as printed>".
- "freightCurrency" / "insuranceCurrency": the currency the freight / the insurance is printed in, only when it is
  not the invoice currency (an invoice in USD with "Insurance INR 51.32"); else empty.
- "commissionAmount": a commission printed as an amount, in the invoice currency; "commissionPercent" when it is
  printed as a percentage. Never work one out from the other.
- "igstRate" of an item: the GST / IGST rate % printed for that item (5, 12, 18 ...); 0 when the papers print none.
- "isNfei" is true only when the papers say the goods have no commercial value or are sent free of charge ("No
  commercial value", "Free of cost", "Free sample - not for sale", "Value for customs purpose only"); give those
  words in "nfeiReason". A sample that is sold at a price is not NFEI.
- "tradeBenefit" is the code as printed ("Trade Benefit - NCPTI" gives NCPTI). Do not make one up from the country.
- "originDeclaration": only when the invoice itself declares preferential origin - a "statement on origin", a
  Registered Exporter (REX) number, GSP, or a trade agreement named for these goods (CEPA, ECTA, FTA ...). "Country
  of origin: India" alone is not one.
- "manufacturer": only when the papers name a manufacturer or supporting manufacturer that is not the exporter.
- "containers": the containers of a sea shipment the papers list, each with its seal number and size; else [].
- "isReExport" is true when the papers say the goods were imported earlier and go back or go on (re-export, return
  to supplier, "imported vide Bill of Entry ..."); put the Bill of Entry number and date in "notes".
- "paymentNature" is how the buyer pays, and only when the invoice or the mail says it:
  AP = advance payment (advance, TT in advance, prepaid, payment before shipment);
  LC = letter of credit (L/C, at sight or usance);
  DA = documents against acceptance (D/A, "... days DA", bill of exchange accepted by the buyer);
  DP = documents against payment or direct payment (D/P, CAD, cash against documents, direct payment / TT after shipment).
  A credit period alone ("180 days", "net 30 days") does not say which: leave "paymentNature" empty and give the days
  in "paymentDays". "paymentTerms" is the wording as printed, whatever it says.
- "marks" is only the declaration the client wants printed in Marks & Numbers - usually the RoDTEP / incentive
  sentence the mail gives as a special instruction, also when the mail does not name the box, or the sentence the
  invoice itself prints for it ("WE INTEND TO CLAIM REWARDS UNDER ... (RODTEP) ..."). Take that sentence whole and as
  written, without quotation marks around it. An instruction about the commission, the AD code or the bank, and words
  meant to follow the consignee's name, are not marks.
- "afterName" of the consignee: words the client asks to show after the consignee's name on the shipping bill (for
  example "Subsidiary of Holding Company's Holding Company"). Keep them out of "name", "address" and "marks".
- What the mail text says (AD code, commission, declaration for Marks & Numbers) wins over the invoice.
- The mail text can hold several mails of one conversation, each under a line "--- MAIL n OF m, from ..., date ---",
  the oldest first. Where two mails disagree, the later mail's own words win, and what a mail quotes from an earlier
  mail is as old as that earlier mail; say in "notes" what the later mail changed ("AD code: 6680002 in the mail of
  26 Dec, changed to 0510005 by the mail of 27 Dec"). A mail whose heading says "written by OUR OWN OFFICE" is a
  colleague's, not the client's: use what it says, and say in "notes" that the instruction is the office's own.
  An instruction to hold, stop or cancel the shipment goes first in "notes".
- "district" of the exporter is the revenue district of the place the goods come from. Take it as printed when the
  papers name a district; else work it out from the locality and the PIN code of the exporter's address. The city
  is not the district: Okhla, New Delhi 110020 lies in the district South East Delhi, not New Delhi; Udyog Vihar,
  Gurgaon is Gurugram. Give the district's name only, and leave it empty when the address does not tell.
- Every file is given under a line FILE n: "name". List in an invoice's "papers" every file that was used for that
  invoice, with what it is; a file used for several invoices is listed in each of them. A file that belongs to no
  invoice of the exporter - a supplier's purchase bill, an e-way bill, our own checklist - goes into "otherPapers"
  and never makes an entry in "invoices".
- An SLI (Shipper's Letter of Instruction), a shipping instruction or an annexure to the invoice is a paper of the
  invoice whose number it prints - of every invoice it names, and of all of them when it names none. Take from it
  what the invoice and the packing list do not print: the AD code, the port of discharge and the final destination,
  the delivery terms and who pays the freight, the claims (drawback, RoDTEP, RoSCTL), whether the supply is under LUT
  or with payment of IGST, and the buyer when other than the consignee; its other instructions go into "notes" or
  "otherInstructions". With more than one invoice, put what the SLI says inside the invoice it belongs to. Where
  the SLI and the invoice print different values, keep the invoice's value and name both in that invoice's "notes".
- A packing list (a second sheet of the Excel or its own file) can print something else than the invoice of the
  same number: another consignee or delivery address, other quantities or values, or charges the invoice does not
  print (freight, insurance, service charges). Keep what the invoice prints, do not use the packing list's charges,
  and say in that invoice's "notes" what the packing list prints differently, with its figures ("The packing list
  sheet prints the delivery address ... and Freight Charges 130, Insurance 0.89 - not on the invoice").
- Use a rate as it is written, with all its decimals (an Excel cell can hold 49.954864 where the print shows 49.95).
  A quantity times its rate that differs from the printed amount by a few hundredths is rounding, not a doubt:
  never write a note about it. Write one only when the difference is more than 1 in the invoice currency, or when
  the items do not add up to the invoice total.
- A value that is not in the papers stays empty or 0. Never guess an IEC, a code or a figure.`;

/**
 * The second, text-only question: the reading and the standing instructions the office keeps for this exporter
 * (Party Master > Export AI Rules). The model changes only what an instruction asks for and says what it changed.
 */
export const clientRulesPrompt = (
  reading,
  rules,
) => `Below are (A) the JSON read from the papers of ONE export shipment and (B) the standing instructions an Indian customs broker keeps for this exporter.
Apply the instructions to the JSON. Change only what an instruction asks for and leave every other value exactly as it is. An instruction that the papers already satisfy changes nothing.
Add a list "rulesApplied" to the JSON with one short English line for every value you changed: the box, the new value and the instruction behind it.
Return ONLY the changed JSON, in the same structure (no markdown, no comments).

(A) THE JSON:
${JSON.stringify(reading)}

(B) THE STANDING INSTRUCTIONS OF THIS EXPORTER:
${String(rules || '')
  .trim()
  .slice(0, MAX_RULES_TEXT)}`;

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

const amountOf = (value) => {
  const number = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(number) ? number : 0;
};
const paise = (value) => Math.round(value * 100) / 100;
const GST_RATES = [0.1, 0.25, 1.5, 3, 5, 12, 18, 28];
const ROUNDING = 1; // invoices round the tax to the rupee
const isRupee = (currency) => /^(INR|RS\.?|RUPEES?)?$/i.test(String(currency || '').trim());

/**
 * A model sometimes reads the tax-inclusive grand total as the invoice value even though it was told not to. When the
 * items add up to less and the gap is exactly the tax printed (or exactly a GST rate on the items), the items' total is
 * the invoice value and the gap is the tax. Returns the invoice as it should be used and a line that says what was done.
 */
const sumOf = (lines) =>
  paise((Array.isArray(lines) ? lines : []).reduce((sum, line) => sum + amountOf(line && line.amount), 0));

export function invoiceWithoutTax(invoice) {
  const items = Array.isArray(invoice.items) ? invoice.items : [];
  const goods = paise(
    items.reduce((sum, item) => sum + (amountOf(item.amount) || amountOf(item.qty) * amountOf(item.unitPrice)), 0),
  );
  // what the invoice should come to: the items, plus the charges it adds, less what it takes off
  const due = paise(goods + sumOf(invoice.addedCharges) - sumOf(invoice.deductions));
  const stated = amountOf(invoice.totalValue);
  const rupee = isRupee(invoice.currency);
  const printedTax = amountOf(invoice.gstAmount) || (rupee ? amountOf(invoice.igstAmountInr) : 0);
  const filled = { ...invoice };
  // a rupee invoice read the right way still owes its two tax boxes
  if (rupee && printedTax && !amountOf(filled.igstAmountInr)) filled.igstAmountInr = printedTax;
  const gap = paise(stated - due);
  if (!goods || gap <= ROUNDING) return { invoice: filled, correction: '' };
  const charges = amountOf(invoice.freight) + amountOf(invoice.insurance);
  if (charges && Math.abs(gap - charges) <= ROUNDING) return { invoice: filled, correction: '' };
  const rate = GST_RATES.find((percent) => Math.abs(gap - (due * percent) / 100) <= ROUNDING);
  const isPrintedTax = printedTax > 0 && Math.abs(gap - printedTax) <= ROUNDING;
  if (!isPrintedTax && rate === undefined) return { invoice: filled, correction: '' };
  filled.totalValue = due;
  filled.gstAmount = gap;
  if (rupee) {
    filled.igstAmountInr = gap;
    if (!amountOf(filled.taxableValueInr)) filled.taxableValueInr = due;
  }
  const what = rate === undefined ? 'the tax printed' : `${rate}% tax`;
  return {
    invoice: filled,
    correction: `Invoice ${invoice.invoiceNo || ''}: the total printed, ${stated.toFixed(2)}, has ${what} of ${gap.toFixed(2)} in it. The invoice value taken is ${due.toFixed(2)} and the tax is kept apart - compare both with the paper.`,
  };
}

// The natures of payment a paper can state (the Invoices tab has NA as well, which nobody prints on an invoice).
const PAYMENT_NATURES = ['AP', 'LC', 'DA', 'DP'];
const paymentNatureOf = (value) => {
  const code = String(value || '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 2);
  return PAYMENT_NATURES.includes(code) ? code : '';
};

/**
 * Says for every invoice where its nature of payment comes from, for the line the screen shows: 'papers' when the
 * first reading had it, 'rules' when the exporter's Export AI Rules put or changed it, '' when there is none.
 * `read` is the reading of the papers, `final` the same reading after the rules.
 */
export function withPaymentSource(read, final) {
  const before = (read && read.invoices) || [];
  return {
    ...final,
    invoices: ((final && final.invoices) || []).map((invoice, index) => {
      const first = paymentNatureOf(before[index] && before[index].paymentNature);
      const now = paymentNatureOf(invoice.paymentNature);
      return { ...invoice, paymentNatureFrom: !now ? '' : now === first ? 'papers' : 'rules' };
    }),
  };
}

// "0511.pdf - GST tax invoice": which file is which paper, as the model says; an entry without a file name is dropped
const papersOf = (value) =>
  (Array.isArray(value) ? value : [])
    .map((paper) => ({
      file: String((paper && paper.file) || '').trim(),
      kind: String((paper && paper.kind) || '').trim(),
    }))
    .filter((paper) => paper.file);

/** The line that names a file to the model, put in front of the file: FILE 2: "Packing List 0511.pdf". */
export const fileHeading = (file, index) =>
  `FILE ${index + 1}: "${String((file && file.originalname) || `file ${index + 1}`).slice(0, 120)}"`;

/** The model's answer in the agreed shape whatever it left out: always an "invoices" list and a "notes" list. */
export function tidyShipment(answer) {
  const data = asObject(answer);
  let invoices = Array.isArray(data.invoices) ? data.invoices.map(asObject) : [];
  // an answer in the older one-invoice shape (invoiceNo and items at the top)
  if (!invoices.length && (data.invoiceNo || Array.isArray(data.items))) {
    const { invoiceNo, invoiceDate, currency, incoterm, totalValue, freight, insurance, items } = data;
    invoices = [{ invoiceNo, invoiceDate, currency, incoterm, totalValue, freight, insurance, items }];
  }
  const lines = (value) => (Array.isArray(value) ? value : []).map((line) => String(line || '').trim()).filter(Boolean);
  // "Service Charge 82.00" lines: a label and an amount above zero, nothing else
  const moneyLines = (value) =>
    (Array.isArray(value) ? value : [])
      .map((line) => ({
        label: String((line && line.label) || '').trim(),
        amount: Math.abs(amountOf(line && line.amount)),
      }))
      .filter((line) => line.amount > 0);
  const corrections = [];
  invoices = invoices.map((read) => {
    const { invoice, correction } = invoiceWithoutTax({
      ...read,
      items: Array.isArray(read.items) ? read.items.map(asObject) : [],
    });
    if (correction) corrections.push(correction);
    return {
      ...invoice,
      papers: papersOf(invoice.papers),
      // a nature of payment the Invoices tab does not know is no nature at all - the box then stays for the operator
      paymentNature: paymentNatureOf(invoice.paymentNature),
      paymentTerms: String(invoice.paymentTerms || '').trim(),
      notes: lines(invoice.notes),
      addedCharges: moneyLines(invoice.addedCharges),
      deductions: moneyLines(invoice.deductions),
    };
  });
  return {
    ...data,
    exporter: asObject(data.exporter),
    consignee: asObject(data.consignee),
    buyer: asObject(data.buyer),
    claims: asObject(data.claims),
    invoices,
    otherPapers: papersOf(data.otherPapers),
    notes: lines(data.notes),
    otherInstructions: lines(data.otherInstructions),
    rulesApplied: lines(data.rulesApplied),
    corrections,
  };
}
