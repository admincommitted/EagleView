// What the error numbers in a CSN acknowledgement mean: the "Error Code List" of ICEGATE's message guide for SACHM22
// (Cargo Summary Notification, version 1.6 of 14-Aug-2026). The words are those of the guide; an acknowledgement
// usually brings its own words too, and those are shown first.
const CODES = `
01 Duplicate Records
02 No Attribute Exists for Mandatory Object
03 Invalid Message Type
04 Invalid Reporting Events
05 Reporting Port Not Match with Submission Port
06 Mandatory Field Contains Null Value
07 Invalid Vessel Movement Type
08 Invalid Submitter Type
09 Invalid Submitter Type/Code
10 Invalid Authorized Person Code
11 Invalid Shipping Line Code
12 Invalid Carrier/Submitter Code-ASC
14 Invalid Mode of Transport
15 Invalid Transport Means
16 Invalid Transport Means No/IMO Code
17 Invalid Vessel Code
19 Invalid Voyage Number
20 Invalid Voyage Call Number-VCN
22 Invalid Expected Time of Arrival
23 Invalid Expected Time of Departure
24 Invalid Rotation/Voyage Call Number
28 Invalid Port of Call Code/Name
29 Invalid Port of Next Call Code/Name
30 Invalid Type of Packet
31 Invalid HS Code
32 Invalid UNO Code
33 Invalid IMDG Code
34 Invalid UCR Type
35 Invalid UCR Code
36 Invalid Transhipper Code
37 Invalid Acceptance Port Code
38 Invalid Receipt Port Code
39 Invalid Consignor Code Type
40 Invalid Consignor Code
41 Invalid Buyer Code Type
42 Invalid Buyer Code
43 Invalid Consignor Country Code
44 Invalid Buyer Country Code
45 Invalid Notified Party Code Type
46 Invalid Notified Party Country Code
48 Invalid Unit of Weight
49 Invalid Unit of Volume
50 Invalid Currency Code
51 Total Packets Can Not Be -Ve
52 Gross Weight Can Not Be -Ve
53 Net Weight Can Not Be -Ve
54 Gross Volume Can Not Be -Ve
55 Invoice Value Can Not Be -Ve
56 Invalid MC Consolidated Flag For CSN
57 Invalid MC Previous Declaration Value
58 Invalid First Port Code
59 First Port is Not Same as Port of Reporting
60 Invalid Destination Port Code
61 Invalid Next Port Code
62 Invalid Cargo Type
63 Invalid Item Type
64 Invalid Cargo Movement Type
65 Invalid Packet Type
67 Invalid Nature of Cargo
68 Invalid Split Cargo Value
69 Invalid Equipment Serial Number
70 Invalid Equipment Type
71 Invalid Equipment Identification
72 Invalid Equipment Size
73 Invalid Load Status
75 Invalid Seal Type
76 Invalid SOC Flag
78 Total Packet Can Not Be -Ve in Equipment
79 Weight Can Not Be -Ve in Equipment
82 Container Bond Not Found For the Agent
84 Invalid Seal Number
91 Port of Call Can Not Be Same as Next Port of Call
92 Invalid Consolidator PAN
93 Incorrect Reporting Event
99 Invalid CIN Type for CSN
105 HC Transport Equipment Not Declared in MC Equipment Details
111 Invalid Notified Party PAN
112 Notified Party Name is Null
113 Cargo Details Missing for Consolidated = S
114 Cargo Reference Missing
115 Invalid MC CargoType+CargoMvmt+Consolidated+PrevDecl Combination
116 Invalid HC Consolidated Value
117 Invalid HC Previous Declaration Value
118 Invalid HC Combination of CargoMvmt+CargoType+Consolidated+Previous
119 IMDG Code is not Matching With UNO Code
120 UNO Code is not Matching With IMDG Code
121 Missing Cargo Reference Information
122 MC-MBL Details Already Exists
123 HC-HBL Details Already Exists
124 CIN_TYPE+CIN_NO Already Referenced
125 CSN_No+CSN_Dt Already Referenced
126 Invalid Cargo Type and Cargo Movement Combination
127 Total Pckt > 0 for Empty Container
128 Weight > 0 for Empty Container
129 Invalid Accept Port Name
130 Invalid Receipt Port Name
131 Consignor Name is Null
132 Consignor PostCode is Null
133 Consignor Country SubDivision Name is Null
134 Invalid Consignor Country SubDivision Code
135 Consignee Name is Null
136 Invalid Consignee Code Type
137 Consignee PostCode is Null
138 Consignee Country SubDivision Name is Null
139 Invalid Consignee Country SubDivision Code
140 Notified Party Name is Null
141 Notified Party PostCode is Null
142 Invalid Notified Party Country SubDivision Name
143 Invalid Notified Party Country SubDivision Code
144 Invalid Notified Party PAN
145 Goods Description is NULL
146 Duplicate Equipment in line+sline
147 Invalid Transhipper Bond Number-TP/TG
148 Incorrect Cin_Type+Cin_No in MC
149 Incorrect Cin_Type+Cin_No in HC
150 PAN Not Authorised To Submit Declaration
151 Incorrect CSN Rep-Event Referred in MC
152 Incorrect CSN Rep-Event Referred in HC
155 Duplicate Call Number in Cargo Itinerary
157 Duplicate HS Code in Cargo Items
158 Consolidator PAN Should be Same as Submitter PAN
159 Incorrect Cin Type in MC
160 PAN Not Authorised To Submit HBL
161 Incorrect Cin_Type in HC
162 Invalid Cargo Type
163 Missing House Cargo Details for Given Consolidated Cargo
164 Mentioned MC-BL Not Matching With CSN BL
165 Mentioned HC-BL Not Matching With CSN BL
166 MC-Consolidator PAN is Same as Previous Consolidator PAN
167 HC-Consolidator PAN is Same as Previous Consolidator PAN
168 Invalid Consolidator PAN Format
170 Consolidator PAN Mismatch
171 Previous Declaration is Not Mentioned in MC-Ref
172 Previous Declaration is Not Mentioned in HC-Ref
220 Incorrect Equipment Weight For Container Type CN
221 Total Pckg Mismatch in Transport Doc/Transport Item/Transport Eqmt
225 Pckg in MC Does Not Match With Total Pckg in HC Ref
226 Incorrect Reporting Events For MesgType=F
227 Incorrect Reporting Events For MesgType=A
228 Invalid Reporting Events For MesgName=SACHM22
230 Entity/Submitter MisMatch For Amendment Message
231 Pckt Type Not Match in Transport Document and Item Details
239 Equipment Details Missing For Given Line+Sline No
240 Itinerary Details Missing For Given Line+Sline No
251 Cin_Type+Cin_No in MC is Closed/Deleted
252 Cin Mentioned in MC is Not Top Most CIN
253 Cin_Type+Cin_No in HC is Closed/Deleted
254 Cin Mentioned in HC is Not Top Most CIN
263 MC-MBL Should Have Split Cargo = Y
264 HC-HBL Should Have Split Cargo = Y
283 Carrier-ASC/ASA Not Registered in SCMTR Application
284 Invalid Carrier/Submitter Code
293 Cin_Type+Cin_No in MC Already Referred for Given Reporting Event
294 Cin_Type+Cin_No in HC Already Referred for Given Reporting Event
295 Total Pckt in Empty Cntr Should be Mentioned As One
296 Total Packages Can Not Be Zero for Non-Empty Container
297 Serial Number is Null in Vessel/Cargo Itinerary
298 Duplicate Serial Number in Vessel/Cargo Itinerary
299 Duplicate EqmtSrNo in Vessel/Cargo Equipment
300 SQL/Run-Time Error Occurred While Validation
301 Incorrect CSN Detail in Amendment
303 Duplicate Amendment Request For a Record
304 Only Update-U is Allowed
305 Incorrect Message Type For Amendment
306 Line_No+Sline_No Not Exists For Update/Delete
307 Line_No+Sline_No Already Exists For Addition
316 CSN No/Date Not Exists For Amendment Request
318 InCorrect Records in Amendment Request
319 CSN Amendment is Already Pending for Approval
320 CSN is Linked to Other CSN- Amendment is Not Allowed
321 CSN is Closed- Amendment is Not Allowed
324 CSN Amendment Fetch Error
326 Cin_Type+Cin_No Not Exists For Update/Delete
327 VCN of CSN Does Not Match with VCN of CSN/SAM/SDM
328 VCN of CSN Does Not Match with VCN of CSN/SAM/SDM
329 Consolidator PAN Can Not Be Blank
340 Invalid Consignee Code Type for Cargo Type = IM
341 Invalid Consignee Code Type for Cargo Type = CG
342 Invalid Consignor Code Type for Cargo Type = EX
343 Invalid Consignor Code Type for Cargo Type = CG
344 Entity(ASC/ASA/ANC) is Not Valid
345 Site is Not Live for SCMTR Messages
353 BL of One ASC/ASA is Allowed in a CSN
354 Special Character Not Allowed in MBL No
355 Special Character Not Allowed in HBL No
356 Special Character Not Allowed in Cntr No
359 Redundant House Details for BL
360 Consolidator-PAN should be of Actual Consolidator
363 BL Can not have Line Number as Zero
364 HBL Can not have Sub-Line Number as Zero
365 Cargo Movement Should be LC As Per Receipt Port
366 Cargo Movement Can Not Be LC As Per Receipt Port
367 Incorrect Port of Call in Itinerary as per Reporting Port
369 Invalid Consignor PAN
370 Redundant House Details for BL
373 Entry Inward is Granted - CSN Amendment Not Allowed
378 Incorrect Cargo Movement Type For Export-EX Cargo
379 Incorrect Cargo Movement Type For Transit-TR Cargo
611 Out of Charge is Already Issued`;

// 401-438 say a mandatory object is missing, 441-478 that an object should not be there; both run over one list
const OBJECTS = [
  'Declaration Reference',
  'Authorised Person',
  'Vessel Details',
  'Voyage Details',
  'TM_Ship Itinerary',
  'Arrival/Departure Details',
  'TM_Transport Equipment',
  'TM_Supporting Documents',
  'TM_Additional Declaration',
  'Person Details',
  'Person Identity',
  'Crew Effect',
  'Visa Details',
  'Ship Stores',
  'MC_Supplementary Declaration',
  'MC_Supporting Documents',
  'MC_Reference',
  'MC_Previous Declaration',
  'MC_Location Customs',
  'MC_Transshipper',
  'MC_Transport Document',
  'MC_Item Details',
  'MC_Transport Equipment',
  'MC_itinerary',
  'MC_Additional Declaration',
  'MC_TransportMsr',
  'HC_Declaration Reference',
  'HC_Previous Reference',
  'HC_Transport Document',
  'HC_Transshipper',
  'HC_Item Details',
  'HC_Location Customs',
  'HC_Transport Equipment',
  'HC_Additional Declaration',
  'HC_itinerary',
  'HC_Supporting Documents',
  'HC_TransportMsr',
  'HC_Supplementary Declaration',
];

const TEXT_OF = new Map(
  CODES.trim()
    .split('\n')
    .map((line) => [String(Number(line.slice(0, line.indexOf(' ')))), line.slice(line.indexOf(' ') + 1)]),
);
OBJECTS.forEach((object, index) => {
  TEXT_OF.set(String(401 + index), `Mandatory Object ${object} is Missing`);
  TEXT_OF.set(String(441 + index), `Object ${object} is Redundant`);
});

/** The words of the guide for an error number ('' when the number is not one of a CSN's). */
export const errorText = (code) => TEXT_OF.get(String(Number(code))) || '';
