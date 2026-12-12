# iCaffe and Logi-Sys study notes (for building the same in EagleView)

Read on 12-Dec-2026 from the two live systems the office uses:

- iCaffe: `icaffe.in/committedcargo` (Hans Infomatic)
- Logi-Sys 6.44A: `committedcargo.mylogisys.com` (Softlink)

## How this was read, and what it does not cover

- Read only. Nothing was saved, submitted or changed in either system.
- No existing job was opened for editing. Both systems lock a job when it is opened, and staff were working live.
  So job screens were read from blank "new entry" forms and from the page scripts.
- Tabs that only open after a job is saved (iCaffe SEZ amendment detail, Logi-Sys Product tab, SCMTR sub-tabs,
  consol sub-tabs) were read from the page script, not seen filled in on screen.
- Server-side logic is not visible from a browser: how a file is validated and written on the server was not seen.
  Where a file layout is given below it comes from real submitted files; where no file existed it says so.
- The EagleView side of each comparison is by file and menu name, not by reading every screen's code.

## Who uses what (found from the data)

| System | Used for | Evidence |
|---|---|---|
| iCaffe | Import (Bill of Entry) | Import Air jobs up to no. 9908 dated 11-Dec-2026 |
| Logi-Sys | Export (Shipping Bill) | Jobs created the same morning (EXP/65147/26-27); 368 export jobs in the last 7 days |
| Logi-Sys Import | not used | Import list empty for the fiscal year; no Bill of Entry in ICEGATE Communicator since Apr-2024 |
| iCaffe IGM, SEZ, e-Way Bill | not used | 0 IGM jobs, 0 SEZ jobs, 0 SEZ licences, 150 jobs sampled all "NOT GENERATED" |
| Logi-Sys SCMTR CSN, CGM | not used | 0 CSN jobs (this and last fiscal year), CSN setup blank, 0 CGM entries since Apr-2024 |

Logi-Sys ICEGATE Communicator holds about 33,200 entries from Jun-2024 to 05-May-2026. The ones sampled were all
export `.sb` flat files sent by "Manual Upload". After 05-May-2026 there is no entry, although about 12,000 more
export jobs were created. Where those are filed from was not found inside Logi-Sys.

---

# Part 1 - iCaffe

## Divisions and menu

Four divisions chosen after login: Export Air, Import Air, Export Sea, Import Sea (branch New Delhi, year 2026-27).
Menu groups in every division: System, Masters, Operation, EDI Operation, Accounts, Reports.

## Bill of Entry screen (EDI Operation > Bill Of Entry)

Tabs: Query, Masters, Invoice, Items, Get Report.

**Query tab filters:** Job No, Date range, BE No, Importer, IGM No, Container No, MAWB/MBL, HAWB/HBL, Invoice No,
Supplier, Head Desc, User Job No, CTH, Item Description, Scheme Code, Licence No, Docket No, Vessel, Created By,
Job Type (All / Home Consumption / Warehouse / ExBond), Display (All / Top 30 / 50 / 100), Jobs / OCR Jobs.
Buttons: Query, Clear, New Job, Read Flat File, Read XML, Download Sample.

**Job list columns and per-row actions:** Edit, Job No, Job Date, Docket No, Type, Importer, Location, Ass. Value,
Duty, Submission Status, BE No, BE Date, BE Track, Checklist, Duplicate, Validate, Submit Job, Queue In, Queue Out,
BE Status, Query Reply, BE Copy, Status, Excel, eSanchit, Exbond, Amend, Bulk, Track Activity, Post Tally Json,
Locked By, Add/Remove Job in Queue By, Un-Registered, Void, Created By, MAWB, HAWB, Remarks, Bulk Item.
Row colours: locked job, void job, BE number received.

**Masters tab:** Importer (location, Govt IEC, CHA, IEC name/code, branch sr no, address, AD code, CTX type and
number, state), Sub-agent, Shipment (user job no, port code, transport mode, country of origin, origin port,
country of consignment, bond, certificate), BE specification (BE type H/W/X, Kacha BE, importer type, green channel,
high sea sale, section 48, first check, prior BE, payment method Transaction/Deferred, provisional assessment,
docket owner), IGM grid (IGM no/date, MAWB no/date, HAWB no/date, inward date, total pkg, pkg code, gross wt, unit,
marks, line no).

**Invoice tab:** invoice sr no, no, date, value, currency, terms (FOB/CF/CI/CIF), misc charges included / not
included, supplier, broker, SVB loading, buyer-seller related, nature of transaction, terms of payment, valuation
method, third party, AEO. Tools: Read Excel, Re-Calculate Duty All Inv, Update Exchange Rate, Copy From Other Job,
Duplicate Invoice, Arrange Invoice Serial No, Delete Multiple Invoice, cumulative freight/insurance.

**Items tab:** RITC, CTH, CETH, rate type, product code, description, qty, unit, unit price, amount, IGST, SVB item
wise, duty rows (BCD, CVD, Adl CVD, SWS, SAPTA, Health Cess, Other), scheme code, licence, re-import, RSP duty, NCD,
anti-dumping, Single Window (info type, constituent, production, control, statement, supporting docs), previous BE,
FOC, policy para. Tools: Fetch Item, Copy Item, Read File, Customs Duty Calculator, Add to Template, Add In Middle,
Arrange Item Serial No, Validate Job. Footer shows invoice total, item total, mismatch, CIF total, total duty.

**Get Report tab (34 formats):** Complete Annexure Part 1 and 2, Checklist, Invoice Wise Checklist, Other Format
Checklist, ADC Sheet, Annexure-1 Declaration (only values / with / without), Bond Details, CHA Checklist,
Classification Details (and Anti-Dumping), Declaration, Duty Exemption Details, Ex Bonded Job Detail, Form-I
Section-II, IGM Details, Import Declaration (only values / with / with new / without), Invoice Particulars, Item
Description, Job Audit Trail, Manual BE (normal / A4 / without line), Master Details, ReImport Details, Shipping
Bill (and without line), Tranship Permit. Option to mail the checklist.

## Not found in EagleView (by name)

- Customs: SEZ BE / SEZ amend / SEZ licence master, land IGM entry, EGM, e-Way Bill (import), queue submission
  (many jobs at once), Tally export / "Post Tally Json", job lock + Release Job, separate Ex-Bond entry screen.
- Job reports: the Annexure / Declaration / Form-I / Manual BE / Tranship Permit / ReImport / Audit Trail formats,
  and EDI reports (Job Register, Job Summary, BE/SB Acknowledgement, User Based Job Report, Month-wise, Licence
  Details).
- Masters: Segment, Region, Stuffing, DeStuffing, Document, Bank BRO, Vehicle Owner, Shipment Plan, Notification
  Country, Agencywise CTH, Antidumping, Cess Schedule, ROSL DBK.
- Operation: Courier Dispatch / Delivery Confirmation, Letter Templates, Mail Scheduler, sea Bill of Lading, HBL
  Stock, Shipping Instructions (INTTRA), invoice types Transport / Brokerage / Bulk Freight.
- Accounts: GSTR-9, Fixed Asset Register, Depreciation Chart, AuditTrail report, Group Summary.
- System: role master and role assignment, bulk permission copy, client / associate logins.

## iCaffe IGM (land customs)

This is a land (truck / rail) IGM, not air or sea: transport mode defaults to "T".

- Master: CHA code (filled from the port), Port, Shipment Port, Port of Report, Transport Mode, arrival date/time.
- Transporter: name, two address lines, state. Owner: vehicle reg no, country, name, address, city, state.
- Cargo grid: line no, BL no/date, port of shipment, port of destination, packages, package type, gross weight,
  unit, IEC code/name, marks, goods description.
- Container popup: sr no, wagon no, seal no, container no.

Logic:
1. Choosing the port checks that the CHA is registered there; otherwise the port is cleared.
2. Save returns the job number; then Modify and Print are enabled.
3. An ICEGATE ID must be chosen. The server validates the job and writes a `.igm` flat file named
   `I` + job no + port code.
4. Three outputs: unsigned download, DSC-signed download, "Mail to ICE Gate".

## iCaffe e-Way Bill (import)

Makes a JSON file for the user to upload on `ewaybillgst.gov.in`; it does not talk to the portal itself.

Tabs: Search, E-WAY Bill Details, E-WAY Bill Items.

- Fixed: Supply Type Inward, Sub Type Import, Doc Type Bill of Entry.
- Transaction Type: Regular / Bill To-Ship To / Bill From-Dispatch From / Combination.
- Supplier from the job; state "OTHER COUNTRIES" (99), GSTIN "URP", PIN 999999.
- Importer (name, address, PIN, state, GSTIN) from the job.
- Transporter: mode (Road/Rail/Air/Ship), name, ID, doc no/date, distance, vehicle no, vehicle type (Regular/ODC).
- Items: HSN, description, qty, unit, taxable amount, IGST rate/amount, cess, CGST, SGST.

Logic:
1. Edit on a job fills importer and supplier; Doc No / Date take the BE number and date.
2. One or more invoices must be chosen; a single invoice is selected automatically. A second JSON can be made for
   the remaining invoices.
3. Checks on save: doc no/date, user type (Taxpayer / Transporter), PIN, state codes, GSTIN; transporter doc no for
   every mode except road; transporter doc date not before the BE date; distance required and at most 4000 km;
   vehicle no required for road when there is no transporter ID; transporter ID required when user type is
   Transporter.
4. IGST rate and amount recalculate from each other; "Refresh from BE Item" pulls duty again from the BE.

## iCaffe SEZ

There is no separate SEZ Bill of Entry entry screen (the "SEZ" menu link is empty). What exists:

- **SEZ Amend:** tabs Query, Amendment, Masters, Invoice, Items, Get Report. Amendment needs BE no/date, request
  letter no/date, amendment code and reason. Clicking an amendment row makes a copy of the job (an "amended job");
  changes go into the copy. Each IGM / invoice / item line carries a mode Amend / Add / Delete.
  16 amendment codes: change BE details, NOMBL/NOMAWB, IGM, invoice, item; add IGM, container, invoice, item,
  supporting docs, statement; delete IGM, container, invoice, item, supporting docs.
- **SEZ Amend Submit:** unsubmitted / submitted lists, ICEGATE ID, Submit, File Mail to ICE Gate, signed / unsigned
  download. File extension `.sezamendbe`, DSC signed.
- **SEZ Licence Master:** URN, importer, IEC, licence no/date, reg no/date, licence code/type, item sr no, port
  code, "Base On" Quantity (qty total, CIF total, unit) or Duty (duty total), read-only balances. Reg No + Item Sr
  No must be unique; URN must be unique. "Track Details" fetches the licence from ICEGATE.

---

# Part 2 - Logi-Sys

## Menu

About 880 screens: Transactions 189, Reports 458, Administration 130, Directories 62, My Logi-Sys 35, Tools 6.
Transactions groups: Job Order, Regulatory Filing (US AMS, US ISF, Global Manifest Filing), Freight Forwarding
(air / sea / land, export / import, tariff, domestic), Custom Clearing (Import Job, Export Job, Tracking, Container
VGM, Supporting Document), Carrier Operations (INTTRA), ICEGATE Communicator, ICEGATE Workbench, SCMTR - CSN (CSN
Jobs, E-Way Bill, CIM-ESeal), Sales & Service, Billing, Accounts, Exchange Rate.

## Customs job screen (same shape for Import and Export)

Opens as a separate window. Header strip, then tabs, then buttons.

- **Header (Import):** job date, job received on, transport mode (Air/Sea), custom house, job owner, BE type
  (Home, In-Bond, Ex-Bond, SEZ-Z/M/T/V/S/W), filing mode (ICEGATE / Manual / Service Center / SEZ), ICEGATE ID.
- **Header (Export):** same plus loading port and S/B type (White Free/DEEC, Green Drawback, Blue DEPB, Yellow
  Dutiable, Pink ExBond, SEZ Regular, SEZ ExBond, SEZ DTA Procurement).
- **Tabs:** General, Entity, SEZ Info, Shipment, Invoice, Product, Exch. Rate, Bond/Cert. (import only), eSanchit,
  Charges, Financials; icon tabs E-Docket, Requirements, Icegate, UDF, Tracking, Activity, Notes, History.
- Labels in italic are the fields that go into the ICEGATE file.
- Product tab does not open until an invoice exists.
- Bottom buttons: Copy Previous Job, Import/Export Data, Declarations, Save, Save & Close, Save & New.

**Import General:** importer + address + branch sr no + state + IEC + AD code, registration type and number,
importer ref no, air custodian, port of shipment, country of shipment, country of origin, final destination, BE
heading, quotation, sales person, documentation executive, payment method (Transaction / Deferred), cleared under
RMS, UCR type and no, ref type (Job Order / Shipment), doc filing status (Normal / Prior), transhipment, special
permission (Sec 46, first check, green channel, kachha BE, Sec 48, provisional assessment), BE number/date, high
sea sale + seller block.

**Import Shipment:** airline, flight no, flight/inward date, IGM no/date, MAWB no/date, HAWB no/date, line no,
packages + unit, gross wt, net wt, volume, chargeable wt, marks; gateway IGM no/date, port of reporting; container
window (container no, seal, load type, type, truck no, packages stuffed, weights). Actions: Initialise from
Shipment, Fetch IGM Number, Check IGM Status at ICEGATE, Check AWB Status at ICEGATE.

**Import Invoice:** invoice no/date, TOI and place, currency, product value; other charges (misc, agency, discount,
loading, freight, insurance, high-sea additional charge, revenue deposit, landing charge); supplier / seller /
broker / third party; related-party block; SVB block; PO, contract, LC, terms of payment, nature of transaction,
valuation method, AEO; misc charge codes A to N. Tools: Copy Invoice, Quick Entry, OCR, Bulk Update, Charge
Distribution, ReCalc licence values.

**Export General:** exporter + address + branch sr no + state + IEC, registration, DBK bank and account, consignee,
buyer if different, hand carry, exporter ref no/date, exporter type, SB number/date, RBI approval, GR waived / GR
no, RBI waiver, bank / dealer, AD code, EPZ code, notify.

**Export Shipment:** discharge port/country, destination port/country, airline, flight no/date, EGM no/date, MAWB,
HAWB, pre-carriage, place of receipt, gateway port, state of origin, nature of cargo, packages, loose packages,
weights, volume, marks. Sub-windows: Stuffing Details, Invoice Printing, Shipping Bill Printing, Ex-Bond Details,
Annex C1 Details, Packing Details.

**Export Invoice:** invoice no/date, TOI and place, currency, price includes, taxable value for IGST (Product
Value / Product FOB), invoice value, product value, FOB packing; freight / insurance / other charges; buyer /
third party; other info.

**eSanchit tab:** grid with doc level, invoice sr no, item sr no, IRN, doc type, ref no, ICEGATE ID, issue date,
expiry date, issued at, upload date-time, ICEGATE file name, file type. Actions: Add, Edit, Delete, Select from
Master, Copy, Send for Signature, Download Signed PDF, Update IRN, Check Missing Document(s).

## Calculation and warning rules (from the page script)

- Export FOB = invoice value x rate, minus freight (for CIF, C&F) and minus insurance (for CIF, C&I).
- Drawback = rate % of FOB, or cap x quantity, whichever is lower. Below Rs 50 it becomes zero. A further limit
  compares with one-third of PMV.
- RoDTEP = lower of [rate % of min(FOB, PMV x 1.5)] and [per-unit cap x SQC quantity / units].
- RoSCTL = state part + central part, each the lower of rate % of FOB and cap x quantity.
- Export IGST = taxable value x rate / 100.
- PMV = FOB x PMV % ; rate per unit rounded to 0.01.
- SQC quantity = product quantity x unit conversion factor (from the server).
- Import invoice: confirm when freight is above 20 % or insurance above 1.125 % of the value; "No" resets them.
- Import invoice total = product value + misc charges.
- Import loading amount depends on "Loading On" (FOB adds freight and insurance, CIF none, C&F adds insurance, C&I
  adds freight).
- Item total not equal to invoice product value: asks to update the invoice value.
- Item unit different from the CTH unit: warning.
- New CTH with existing notifications: asks whether to keep them.
- Net weight cannot be more than gross weight.

## Submit screen (Shipping Bill / Bill of Entry)

Fields: Job No, submission date/time, Fresh or Amendment, "Put N.A for empty fields", "Stop if errors >",
Sending Method (API / Manual Upload / Email), Format (JSON / Flat file; API forces JSON).

Flow:
1. Job must be active.
2. If Single Window details exist, asks whether to include them.
3. If the job was submitted before, asks: keep the existing ICEGATE reference number or make a new one.
4. Amendment needs amendment type, amendment job no, request letter no and date, reason, and at least one type
   ticked. The earlier file must be `.sb` / `.be`, `.sbamd` / `.beamd` or `.json`.
5. "Send for Signature" puts the file in a signing queue; a desktop Signer Tool signs it with the DSC.
6. A progress line shows the server task; then the result and an error list that can be downloaded.

## Shipping Bill flat file (.sb) as Logi-Sys writes it

ICES 1.5, message `CACHE01`. Read from 10 files that were really submitted between Jun-2024 and May-2026.

```
HREC<GS>ZZ<GS><ICEGATE id><GS>ZZ<GS>INDEL4<GS>ICES1_5<GS>P<GS><GS>CACHE01<GS><control no><GS><yyyymmdd><GS><hhmm>
<TABLE>SB
F<GS>INDEL4<GS><job no><GS><job date><GS><sb no><GS><sb date><GS>...
<TABLE>INVOICE
<TABLE>EXCHANGE
<TABLE>ITEM
<TABLE>DBK
<TABLE>SW_INFO_TYPE
<TABLE>STATEMENT
<TABLE>Supportingdocs
<END-SB>
TREC<GS><control no>
```

- `<GS>` is ASCII 29. Lines end with CRLF.
- Every data row starts with: `F` (fresh), custom house, job no, job date, SB no, SB date (the last two blank on a
  fresh filing).
- Field counts seen: SB 50, INVOICE 49, EXCHANGE 15, ITEM 42, DBK 13, SW_INFO_TYPE 15, STATEMENT 12,
  Supportingdocs 29.
- STATEMENT was missing in files where the item had no statement.
- File name: job number + `.sb`. Control number looked like job number + hhmm in later files.

This matches what EagleView already reads and writes (`utils/customs/sbFileReader.js` for `.sb`,
`utils/customs/beFlatFile.js` for `.be`, `utils/customs/IcegateJsonBuilder.js` for the JSON).
No JSON file from this office was found in Logi-Sys.

## ICEGATE Communicator

List of everything sent and received. Filters: job type (Customs Import, Customs Export, CIM ES, Export CSN, Import
CSN, Air Import CGM, Sea Import CGM), job no, transaction, organisation, dates, custom house, in/out, ICEGATE ID,
"include unknown emails". Columns: date, transaction no, ICEGATE ID, sender, remarks, transaction, organisation,
View, Query Reply, Download, Error Codes. Buttons: Check Mail, Link Unknown Responses, Link with Job.
New menu: Submit B/E, B/E Query Reply, Submit S/B, S/B Query Reply, Submit GR, Submit CIM ES, Submit Export CSN,
Submit Import CSN, Submit Air Import CGM, Submit Sea Import CGM.

Message types it knows:

| Code | Meaning |
|---|---|
| CACHI01 / CACHE01 | Submit B/E / Submit S/B |
| CHCAI02, CHCAI02_A | B/E acknowledgement (and amendment) |
| CHCAI03, CHCAI03_A | B/E negative acknowledgement (and amendment) |
| CHCAI04 | Processed B/E |
| CHCAI05 | B/E query |
| CHCAI07 | B/E appraisal status |
| CHCAI-EO / CHCAI-GP / CHCAI-OOC | Examination order / gate pass / out of charge |
| CHCAE02 / CHCAE03 | S/B acknowledgement / negative acknowledgement |
| CHCAE04 | S/B query |
| CHCAE05 | Assessed SB copy |
| CHCAE06 | GR acknowledgement |
| CHCAE-GP / CHCAE-LEO | e-Gatepass SB copy / LEO SB copy |
| IECHE01, IECHE01D (+ _ACK, _FL, _SACK) | CIM and CIM ESD and their replies |
| SACHM22 (+ _ACK, _FL, _SFL) | SCMTR CSN and its replies |
| CMCHI01 / CHCMI02 | Consol manifest (CGM) and its reply |

## ICEGATE Workbench (new screen)

- Counters on top: not filed, in progress, cleared.
- Filters: job type, search, branch, organisation, customs house, status, updated date range, "up to Out of Charge /
  LEO only" or "including past".
- One row per job: updated, job no, branch, organisation, customs house, declaration no, status, and one button
  with the next step.
- Next-step labels: Enter eSanchit, Upload to eSanchit, File declaration, Watch for the reply, Correct and refile,
  Reply to query, Get assessed copy, View progress.
- Per job panels: messages, activity, eSanchit, milestones.
- Stages: NotFiled, InProgress, Cleared, Past clearance.

## SCMTR - CSN (Cargo Summary Notification)

Message `SACHM22`. Never used by the office.

**Header:** CSN job no/date, source job type (Freight Import / Freight Export / Customs Export / Customs Import),
job / shipment no + Initialize, shipping line, vessel / voyage, vessel IMO code, custom house (sea and ICD only),
ICEGATE ID, authorised person PAN, CSN no/date.

**Two levels:** BL details (master) and HBL details (house), plus History.

**Tabs per BL:**
- Entity: consignor, consignee, notified party, consolidator, each with name, reg type (IEC, PAN, GSN, GSD, GSG),
  reg no, street, address, city, state, country, postal code.
- Shipment Info: BL type, consol indicator, PCIN no/date, type of cargo, item type, cargo movement, nature of
  cargo, loading port, destination, packages, gross volume, invoice value.
- Previous Declaration: CIN type, submitted type, reporting type, CSN number, previous MCIN, split indicator.
- Goods Details: HS code, description, UNO code, IMDG / IMO code, packages, unit.
- Containers: container no, ISO code, size, load status, seal type and no, agent code, VGM weight and unit.
- Itinerary: port of call, next port of call, mode of transport.
- Declarations, eSanchit: always disabled.

**Code lists:** BL type S / C / H; type of cargo IM / TR / EX / CG; item type GC / UB / OT; cargo movement
LC / TI / TC / DT / FT; mode of transport 1 sea, 2 rail, 3 road, 4 air; movement FI / II / IF; manifest type
AM / DM / AT / DT.

**Logic:** Initialize fills parties, BL, goods and containers from the source job; goods can come from freight
items, freight goods or the customs job, and items can be clubbed. Required before save: source job, vessel/voyage,
custom house, authorised person PAN, vessel IMO code, at least one master BL. Initialize stops if the job has no BL
no or a shipment has no HBL no. A locked month blocks changes.

**Submit screen:** manifest no, "SCMTR File At", sending method (Auto File Upload / Manual Upload / Email / API),
Fresh or Amendment (amendment picks the earlier CSN file, ticks amendment types, needs a reason), Send for
Signature. Setup page has only CSN Submitter Code and default ICEGATE ID.

No SCMTR file from this office exists, so the JSON was not seen.

## CGM filing (Consol General Manifest) - the nearest thing to IGM filing

Logi-Sys does not file the IGM itself (the airline or shipping line does). It files the consol agent's manifest,
message `CMCHI01`, reply `CHCMI02`. Never used by the office.

**Flow:**
1. Air (or Sea) Import Consol job: one MAWB with its HAWBs (Attached House).
2. Customs tab of the consol is filled.
3. "Submit CGM" from the list; first a lock check on the consol.
4. Submit screen makes the file, has it signed, sends it.
5. Reply comes by mail ("Check Mail"); the CGM Filing list shows Submitted / Received.
6. IGM no, date and year are then filled on the consol and on every house.

**Consol job:** header consol no, date, cargo type (Loose / ULD), consol owner, consol type (Agent / Buyer's
consolidation). Tabs: Entity (destination, origin, selling agent), Shipping Details, Routing, Attached House,
Packing Details, DI, Charges, Financials, Customs, E-Docket.

**Customs tab (air):** custom house, ICEGATE ID, filing mode (Normal / Advanced), IGM number/date, IGM year,
customs ref no/date, custom handled by, shipment type (Total / Part-shipment / Split). Part-shipment grid: part
shipment no, short landed, IGM no/date/year, R. no, shipment type, carrier DO no/date.

**Customs tab (sea), extra:** line number, gateway IGM no/date, shipping line code, vessel code, vessel IMO code,
steamer agent name and code, container cargo type (FCL / LCL).

**Submit CGM screen:** date/time, consol no, custom house, sending method (Auto File Upload / Manual Upload
default / Email), Submit, Send for Signature, Launch Signer Tool. Part Shipment popup to tick which shipments go
in this CGM. If already sent for signing, asks whether to re-submit.

**List prints:** Air Manifest, AWB, CGM Annexure.

**File:** only the message codes are known from Logi-Sys. The layout inside the file was not seen (no file exists
and the server writes it). Get ICEGATE's consol manifest message format document, or one real file, before
building. Customs registration of an air consol agent is 12 characters: the 10-character PAN followed by CN.

## Fetching the IGM (Logi-Sys)

**One job ("Fetch IGM Number"):** needs MAWB / master BL; HAWB optional. Returns IGM no and date, inward date,
flight or vessel, voyage, port of reporting, gateway IGM no and date, line no. Flight, voyage, port and gateway
IGM are filled only when empty; IGM no, date and line no are always overwritten.

**Bulk Fetch IGM:** filters date, importer, customs house, job no, transport mode, BE type, status (Ready, Failed,
IGM Dtls Fetched, No Data). Buttons: Fetch IGM Details, Clear Selection, Download Result.

EagleView already has the single-job fetch for air and sea (`modules/icegate/igm-enquiry`), reading ICEGATE's
public enquiry without login.

---

# Part 3 - What this means for EagleView

**Already there**
- `.sb` and `.be` flat files and CACHE01 / CACHI01 JSON (reader and writer).
- BE amendment tracking, IGM enquiry (single job), own DSC signer tool, e-Sanchit upload helper.

**Worth taking from Logi-Sys**
- Workbench: one list with the next step as a button per job.
- Communicator: one log of every file sent and every reply, with View / Download / error codes.
- The drawback, RoDTEP and RoSCTL cap rules and the freight / insurance warnings above (check whether EagleView
  already applies them).
- Bulk IGM fetch.

**To build only if the office needs it** (none of these is used today)
- e-Way Bill JSON for import (small: a transporter form plus a JSON export).
- CGM filing: import consol job, Customs tab, `CMCHI01` writer, `CHCMI02` reader, submit screen, part shipment.
- SCMTR CSN (sea / ICD consol only).
- SEZ amendment codes and line-wise Amend / Add / Delete, SEZ licence master.
- Land IGM.

**Open questions**
- Where export Shipping Bills have been filed from since 05-May-2026.
- CGM file layout (official document or a sample file).
- Whether the office does any sea / ICD consol work that needs CSN.
