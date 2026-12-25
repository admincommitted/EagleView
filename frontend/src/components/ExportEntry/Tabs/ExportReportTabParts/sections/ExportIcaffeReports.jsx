// The Shipping Bill reports iCAFFE prints and EagleView did not have yet, laid out as iCAFFE's own (read from its
// reports opened for no job, 21-Dec-2026): the numbered particulars grids of the schemes, Annexure A / C, the
// declaration appendices, Form SDF, carting slip, packing list, certificate of origin and the job audit trail.
// Every report reads the job on the screen only. A box the job does not keep (DFIA standard input-output norms,
// drawback raw materials) is printed empty for the exporter to fill by hand, as on a blank iCAFFE copy.
import { asList } from '../../../../../utils/asList';
import { num, itemFobInr } from '../../Schemes/schemeUtils';
import { jobWorkRowsFor } from '../../../../../utils/exportSchemeParts';
import {
  ReportBody, ReportCell, ReportFootnote, ReportHeadCell, ReportLabelCell, ReportPage, ReportRow, ReportTable, ReportTableHeader, ReportTitle,
} from '../../../../JobEntry/Tabs/ReportTabParts/reportTable';
import { ExportReportHeader, EmptyRow } from './ExportSimpleReports';
import { marksOf, packageUnitOf } from '../checklistData';
import { indImpOf } from '../../Schemes/licenceLines';

const typed = (value) => String(value ?? '').trim();
const formatAmount = (value, decimals = 2) => num(value).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
const toSlashDate = (value) => {
  const match = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(value || ''));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value || '');
};
const invoiceSrOf = (item) => String(item.invSr || item.invSrNo || 1);
const itemSrOf = (item, index) => String(item.itemSr || item.itemSrNo || index + 1);
const invoiceNoOf = (invoice) => (invoice && (invoice.no || invoice.invoiceNo)) || '';
const invoiceOfSr = (job, invSr) => (job.invoices || [])[Number(invSr) - 1] || {};
const joinText = (parts, separator = ', ') => parts.map(typed).filter(Boolean).join(separator);
const sbNoOf = (job) => job.sbNo || job.sbNumber || '';
const sbDateOf = (job) => toSlashDate(job.sbDate || job.autoField_26);
const exporterAddressOf = (job) => joinText([job.shipperAddress1, job.shipperAddress2, job.shipperCity, job.shipperState, job.shipperPin]);
const consigneeAddressOf = (job) => joinText([job.consigneeAddress1, job.consigneeAddress2, job.consigneeAddress3, job.consigneeAddress4]);
const brokerOf = (job) => job.chaName || 'COMMITTED CARGO CARE LTD.';
const invoiceListOf = (job) => joinText((job.invoices || []).map((invoice) => joinText([invoiceNoOf(invoice), toSlashDate(invoice.date || invoice.invoiceDate)], ' dt ')));
const weightOf = (value, unit) => (typed(value) ? `${value} ${unit || 'KGS'}` : '');
const yesOrNo = (value) => (/^Y/i.test(typed(value)) ? 'Yes' : 'No');

// ---- the numbered particulars grids (headings, then 1, 2, 3 ... under them, as iCAFFE prints them)

function NumberedGrid({ headings, rows, emptyText }) {
  return (
    <ReportTable>
      <ReportTableHeader>
        <ReportRow>{headings.map((heading) => <ReportHeadCell key={heading} align="center">{heading}</ReportHeadCell>)}</ReportRow>
        <ReportRow>{headings.map((heading, index) => <ReportHeadCell key={heading} align="center">{index + 1}</ReportHeadCell>)}</ReportRow>
      </ReportTableHeader>
      <ReportBody>
        {rows.map((cells, index) => (
          <ReportRow key={index} className="tw:break-inside-avoid">
            {cells.map((cell, column) => <ReportCell key={column} align={typeof cell === 'number' ? 'right' : 'left'}>{cell}</ReportCell>)}
          </ReportRow>
        ))}
        {rows.length === 0 && <EmptyRow colSpan={headings.length} text={emptyText} />}
      </ReportBody>
    </ReportTable>
  );
}

function GridSheet({ title, d, children }) {
  return (
    <ReportPage>
      <ExportReportHeader title={title} d={d} />
      {children}
    </ReportPage>
  );
}

const indigenousOrImported = (value) => (indImpOf(value) === 'I' ? 'Indigenous' : 'Imported');

/** iCAFFE "Third Party Exports": the items exported for another exporter (Items > Third Party window). */
export function ThirdPartyExportsReport({ d, items }) {
  const job = d || {};
  const rows = (items || []).map((item, index) => ({ item, index })).filter(({ item }) => /^Y/i.test(typed(item.thirdParty)) && typed(item.tpExpIec || item.tpExpName))
    .map(({ item, index }) => [
      invoiceNoOf(invoiceOfSr(job, invoiceSrOf(item))) || invoiceSrOf(item), itemSrOf(item, index), joinText([item.tpExpName, item.tpExpIec ? `(IEC ${item.tpExpIec})` : ''], ' '),
      item.tpExpBranch || '', joinText([item.tpExpAddress1, item.tpExpAddress2, item.tpExpCity, item.tpExpPin]),
    ]);
  return (
    <GridSheet title="Third Party Exports" d={d}>
      <NumberedGrid headings={['Invoice Number', 'Item Serial Number', 'Name of the Manufacturer', 'Branch Serial Number', 'Address']} rows={rows} emptyText="No item with Third Party = Y in this job" />
    </GridSheet>
  );
}

/** iCAFFE "DEEC / EPCG Licences Particulars" (its heading: "DEEC / EPCG Particulars"). */
export function DeecEpcgReport({ d, licenseItems }) {
  const rows = (licenseItems || []).filter((row) => !/^DFIA/i.test(typed(row.licType)))
    .map((row) => [row.invNo, row.itemNo, row.regNo || '', row.snE || '', row.snC || '', formatAmount(row.expQty || row.qty, 3), row.uqc || '', indigenousOrImported(row.indImp)]);
  return (
    <GridSheet title="DEEC / EPCG Particulars" d={d}>
      <NumberedGrid
        headings={['Inv Sr No.', 'Item Sr No', 'Registration Number', 'Serial Number In Part E', 'Serial Number In Part C', 'Quantity', 'Accounting Unit', 'Whether Indigenous / Imported']}
        rows={rows}
        emptyText="No DEEC / EPCG licence row in this job (Scheme > License)"
      />
    </GridSheet>
  );
}

/** iCAFFE "DFIA Licenses Particulars" (its heading: "DFIA / EPCG Licences Particulars"). */
export function DfiaReport({ d, licenseItems }) {
  const rows = (licenseItems || []).filter((row) => /^DFIA/i.test(typed(row.licType)))
    .map((row) => [row.invNo, row.itemNo, row.ioGroupCode || '', row.ioSrNo || '', row.ioNormsSrNo || '', formatAmount(row.expQty || row.qty, 3), row.uqc || '', indigenousOrImported(row.indImp), row.fileNo || '', row.licNo || row.regNo || '']);
  return (
    <GridSheet title="DFIA / EPCG Licences Particulars" d={d}>
      <NumberedGrid
        headings={['Inv Sr No', 'Item Sr No', 'Standard IO Group Code', 'Standard IO S.No.', 'Standard IO Norms S.No.', 'Quantity', 'Accounting Unit', 'Whether Indigenous / Imported', 'File Number', 'Licence Number']}
        rows={rows}
        emptyText="No DFIA licence row in this job (Scheme > License, Lic Type DFIA)"
      />
      <ReportFootnote>The standard input-output norms (columns 3 to 5) and the file number are not kept on the job; fill them by hand when needed.</ReportFootnote>
    </GridSheet>
  );
}

/** iCAFFE "Drawback Particulars" printed as "Duty Drawback Details": DBK Sr No and quantity, with the raw material columns. */
export function DutyDrawbackDetailsReport({ d, dbkItems }) {
  const rows = (dbkItems || []).map((row) => [row.invNo, row.itemNo, row.dbkNo || '', formatAmount(row.dbkQty, 3), row.rawMaterialSrNo || '', row.rawMaterialQty || '']);
  return (
    <GridSheet title="Duty Drawback Details" d={d}>
      <NumberedGrid headings={['Inv Sr No', 'Item Sr No', 'DBK Serial Number', 'Quantity', 'Raw Material Sr. No.', 'Raw Material Quantity']} rows={rows} emptyText="No drawback item in this job" />
    </GridSheet>
  );
}

/** "Job Work Particulars": iCAFFE lists it but prints nothing for it, so this is the Scheme > Job Work grid as numbered columns. */
export function JobWorkParticularsReport({ d, items }) {
  const job = d || {};
  const rows = jobWorkRowsFor(job.jobWorkRows, items || []).filter((row) => !row.isGone && typed(row.beNo))
    .map((row) => [row.invSr, row.itemSr, row.notificationNo || '', row.beNo, toSlashDate(row.beDate), row.beInvSr || '', row.actualInvoice || '', row.itemSrInInv || '', row.port || '', row.unit || '', row.qty || '', row.freight || '', row.insurance || '']);
  return (
    <GridSheet title="Job Work Particulars (Bill of Entry Particulars - JOBWORK)" d={d}>
      <NumberedGrid
        headings={['Inv Sr No', 'Item Sr No', 'Notification No', 'BE Number', 'BE Date', 'BE Invoice Sr No', 'Actual Invoice', 'Itm Sr No in Inv', 'Port', 'Unit', 'Quantity', 'Freight', 'Insurance']}
        rows={rows}
        emptyText="No Job Work row with a Bill of Entry in this job (Scheme > Job Work)"
      />
    </GridSheet>
  );
}

/** "Cess Particulars": the export cess of each item (Items > Cess window), as it goes into the ICEGATE file. */
export function CessParticularsReport({ d, items }) {
  const rows = (items || []).flatMap((item, index) => (/^Y/i.test(typed(item.cess)) ? asList(item.cessRows) : [])
    .filter((row) => typed(row.cessActCode))
    .map((row, rowIndex) => [invoiceSrOf(item), itemSrOf(item, index), rowIndex + 1, typed(row.cessActCode).toUpperCase(), typed(row.cessRate), typed(row.quantity) ? formatAmount(row.quantity, 3) : '', yesOrNo(row.itemCessValue)]));
  return (
    <GridSheet title="Cess Particulars" d={d}>
      <NumberedGrid headings={['Inv Sr No', 'Item Sr No', 'Cess No', 'Cess Serial No', 'Cess Rate', 'Quantity', 'Cess on Value']} rows={rows} emptyText="No item with Cess = Y in this job" />
    </GridSheet>
  );
}

// ---- forms and declarations

const SignatureBlock = ({ left = 'Signature of the Exporter / CHA', right = 'Date' }) => (
  <ReportTable className="tw:mt-[26px]">
    <ReportBody>
      <ReportRow>
        <ReportCell look="bare" className="tw:w-1/2 tw:border-t tw:border-solid tw:border-black tw:pt-[24px] tw:text-center">{left}</ReportCell>
        <ReportCell look="bare" className="tw:w-1/2 tw:border-t tw:border-solid tw:border-black tw:pt-[24px] tw:text-center">{right}</ReportCell>
      </ReportRow>
    </ReportBody>
  </ReportTable>
);

// numbered lines: [no, label, value] - a value of null prints the label alone across the line
function NumberedLines({ lines }) {
  return (
    <ReportTable>
      <ReportBody>
        {lines.map(([no, label, value], index) => (
          <ReportRow key={index}>
            <ReportLabelCell className="tw:w-[5%] tw:text-center">{no}</ReportLabelCell>
            {value === null
              ? <ReportCell colSpan={2}>{label}</ReportCell>
              : <><ReportLabelCell className="tw:w-[38%]">{label}</ReportLabelCell><ReportCell>{value}</ReportCell></>}
          </ReportRow>
        ))}
      </ReportBody>
    </ReportTable>
  );
}

const SbLine = ({ job }) => (
  <NumberedLines lines={[['', 'Shipping Bill No.', sbNoOf(job)], ['', 'Shipping Bill Date', sbDateOf(job)]]} />
);

/** iCAFFE "Master Details": the Declaration Form for Export of Goods (to be filled in by the exporter / CHA). */
export function MasterDetailsReport({ d }) {
  const job = d || {};
  const exporterType = /^G/i.test(typed(job.govtIec)) ? '[G]-Government' : '[P]-Private';
  const maker = /^F|^M(ANU)/i.test(typed(job.mercManuf || job.shipperClass)) ? '[F]-Manufacturer' : '[R]-Merchant';
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px] tw:uppercase">Declaration Form for Export of Goods</ReportTitle>
      <div className="tw:mb-[3px] tw:font-bold">To be filled in by the Service Centre</div>
      <NumberedLines lines={[['', 'Date of Presentation', ''], ['', 'Job Number', job.jobNo || ''], ['', 'Shipping Bill No. / Date', joinText([sbNoOf(job), sbDateOf(job)], ' / ')], ['', 'Signature', '']]} />
      <div className="tw:mt-[8px] tw:mb-[3px] tw:font-bold">To be filled in by the Exporter / CHA</div>
      <NumberedLines lines={[
        ['1.', 'CHA Licence Number / Name', joinText([job.chaNo, brokerOf(job)], ' / ')],
        ['2.', 'IEC Code Number / Name', joinText([job.shipperIec || job.ieCode, job.shipperName], ' / ')],
        ['3.', 'Exporter Address', exporterAddressOf(job)],
        ['4.', 'Exporter Type', exporterType],
        ['5.', 'Merchant / Manufacturer', maker],
        ['6.', 'Consignee Name', job.consigneeName || ''],
        ['7.', 'Consignee Address', consigneeAddressOf(job)],
        ['8.', 'Consignee Country', job.consigneeCountry || job.consigneeCountryCode || ''],
        ['9.', 'Port of Destination', job.destPortName || job.destPortCode || ''],
        ['10.', 'Country of Final Destination', job.destCountryName || job.destCountryCode || ''],
        ['11.', 'State of Origin of Export Goods', job.stateOriginName || job.stateOriginCode || ''],
        ['12.', 'EPZ / ICD Code', job.customsPortCode || job.loadingPortCode || ''],
        ['13.', 'Authorized Dealer (AD) Code', job.adCode || ''],
        ['14.', 'RBI Waiver Number', job.rbiWaiverNo || ''],
        ['16.', 'RBI Waiver Date', toSlashDate(job.rbiWaiverDate)],
        ['17.', 'Annexure C Parameters', /^Y/i.test(typed(job.factoryStuffed)) ? 'Yes' : 'No'],
      ]} />
      <SignatureBlock />
    </ReportPage>
  );
}

/** iCAFFE "Annexure C Particulars": Annexure C for export of goods by air. */
export function AnnexureCAirReport({ d, items }) {
  const job = d || {};
  const ar4Rows = (items || []).filter((item) => /^Y/i.test(typed(item.ar4)) && typed(item.ar4No));
  const invoices = job.invoices || [];
  const sumOf = (key) => invoices.reduce((sum, invoice) => sum + num(invoice[key]), 0);
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[2px] tw:uppercase">Annexure - C</ReportTitle>
      <div className="tw:mb-[6px] tw:text-center">( For export of goods by air )</div>
      <NumberedLines lines={[
        ['', 'Shipping Bill No. and Date', joinText([sbNoOf(job), sbDateOf(job)], ' dt ')],
        ['', 'Job No. / Exporter Name / Invoice No.', joinText([job.jobNo, job.shipperName, invoiceListOf(job)], ' / ')],
        ['1.A.', 'Airway bill particulars', null],
        ['(i)', 'Master Airway Bill Number', job.autoField_22 || job.mawbNo || ''],
        ['(ii)', 'Total No. of Pkgs. against MAWB (for consol cargo)', ''],
        ['(iii)', 'House Airway Bill Number', job.autoField_24 || job.hawbNo || ''],
        ['2.', 'Total No. of Packages in S/B', job.autoField_14 || job.totalPackages || ''],
        ['3.', 'Types of Packages (Boxes / Cartons / Bags etc.)', packageUnitOf(job)],
        ['4.', 'Numbers marked on the Packages (1-25 etc.)', marksOf(job)],
        ['5.', 'Gross Weight (in Kgs.)', job.autoField_18 || job.grossWeight || '0'],
        ['6.', 'Net Weight (in Kgs.)', job.autoField_19 || job.netWeight || '0'],
        ['7.', 'Freight charges', sumOf('freightAmount') ? formatAmount(sumOf('freightAmount')) : ''],
        ['8.', 'Insurance charges', sumOf('insuranceAmount') ? formatAmount(sumOf('insuranceAmount')) : ''],
        ['9.', 'Details of AR4 if any', null],
      ]} />
      <ReportTable className="tw:mt-[4px]">
        <ReportTableHeader>
          <ReportRow>{['Sr. No.', 'AR4 or any other Document No.', 'Date', 'Commissionerate', 'Division', 'Range'].map((heading) => <ReportHeadCell key={heading}>{heading}</ReportHeadCell>)}</ReportRow>
        </ReportTableHeader>
        <ReportBody>
          {ar4Rows.map((item, index) => (
            <ReportRow key={index}>
              <ReportCell>{index + 1}</ReportCell><ReportCell>{item.ar4No}</ReportCell><ReportCell>{toSlashDate(item.ar4Date)}</ReportCell>
              <ReportCell>{item.commissionerate}</ReportCell><ReportCell>{item.division}</ReportCell><ReportCell>{item.ar4Range}</ReportCell>
            </ReportRow>
          ))}
          {ar4Rows.length === 0 && <EmptyRow colSpan={6} text="-" />}
        </ReportBody>
      </ReportTable>
      <NumberedLines lines={[['10.', 'Seal No. and name of the sealing agency', '']]} />
      <p className="tw:mt-[8px]">I/We declare that the particulars given above are true and correct.</p>
      <NumberedLines lines={[['', 'Name of the Exporter / CHA', brokerOf(job)], ['', 'ID No. of authorised signatory of CHA', ''], ['', 'Date', '']]} />
      <p className="tw:mt-[10px] tw:font-bold">GOODS ARRIVED, VERIFIED THE NUMBER OF PACKAGES AND MARKS AND NUMBERS THEREON AND FOUND TO BE AS DECLARED.</p>
      <SignatureBlock left="Signature and name of the Examining Officer" right={`For ${brokerOf(job)} - Signature of CHA`} />
    </ReportPage>
  );
}

/** iCAFFE "Annexure C Particulars 1": the ICD / CFS and sea sites version, with the containers and packing. */
export function AnnexureCSeaReport({ d, containers }) {
  const job = d || {};
  const shipmentContainers = Array.isArray(job.Containers) && job.Containers.length ? job.Containers : (containers || []);
  const packing = asList(job.PackingDetails);
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px]">Annexure C Particulars (only to be filled for ICD / CFS and sea sites)</ReportTitle>
      <NumberedLines lines={[
        ['(a)', 'Factory Stuffed (Y/N)', yesOrNo(job.factoryStuffed)],
        ['(b)', 'Sample Accompanied (Y/N)', yesOrNo(job.sampleAccompanied)],
        ['(c)', 'Nature of Cargo', job.natureOfCargo || job.autoField_13 || ''],
        ['(d)', 'Marks & Numbers', marksOf(job)],
        ['(e)', 'Total No. of Packages', job.autoField_14 || job.totalPackages || '0'],
        ['(f)', 'No. of Loose Packets', job.autoField_17 || job.loosePackets || '0'],
        ['(g)', 'No. of Containers', shipmentContainers.length],
        ['(h)', 'Gross Weight', job.autoField_18 || job.grossWeight || '0'],
        ['(i)', 'Net Weight', job.autoField_19 || job.netWeight || '0'],
        ['(j)', 'Unit of Measurement', job.grWtUnit || 'KGS'],
        ['(k)', 'Container details (valid if factory stuffed)', null],
      ]} />
      <NumberedGrid
        headings={['Container Name', 'Size', 'Excise Seal No', 'Seal Date', 'No. of Packets Stuffed']}
        rows={shipmentContainers.map((container) => [container.ContainerNumber || container.containerNo || '', container.ContainerSize || container.size || '', container.ExciseSealNo || container.exciseSealNo || container.sealNo || '', toSlashDate(container.SealDate || container.sealDate), container.NoOfPktsStuffed || container.stuffedPkgs || ''])}
        emptyText="No container"
      />
      <NumberedLines lines={[['(l)', 'Packing details', null]]} />
      <ReportTable>
        <ReportTableHeader><ReportRow>{['Sr. No', 'Packet Numbers From', 'To', 'Type of Packets'].map((heading) => <ReportHeadCell key={heading}>{heading}</ReportHeadCell>)}</ReportRow></ReportTableHeader>
        <ReportBody>
          {packing.map((row, index) => (
            <ReportRow key={index}><ReportCell>{index + 1}</ReportCell><ReportCell>{row.from || row.pkgFrom || ''}</ReportCell><ReportCell>{row.to || row.pkgTo || ''}</ReportCell><ReportCell>{row.type || row.pkgType || ''}</ReportCell></ReportRow>
          ))}
          {packing.length === 0 && <EmptyRow colSpan={4} text="-" />}
        </ReportBody>
      </ReportTable>
      <NumberedLines lines={[['(m)', 'Rotation No', job.rotationNo || ''], ['(n)', 'Rotation Date', toSlashDate(job.rotationDate)]]} />
      <ReportFootnote>Note: columns (m) and (n) are valid only for sea Customs locations.</ReportFootnote>
    </ReportPage>
  );
}

/** iCAFFE "Anneexure - A": the Export Value Declaration (Rule 7 of the Customs Valuation (Export Goods) Rules, 2007). */
export function ExportValueDeclarationReport({ d }) {
  const job = d || {};
  const invoice = (job.invoices || [])[0] || {};
  const box = (on) => (on ? '[X]' : '[ ]');
  // the invoice's nature of transaction, else the SB Header's Shipment Type (S outright sale / C consignment / O others)
  const nature = typed(invoice.natureOfTransaction || invoice.transactionNature || job.shipmentType).toUpperCase();
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[2px]">Annexure - A</ReportTitle>
      <div className="tw:mb-[6px] tw:text-center tw:font-bold">EXPORT VALUE DECLARATION</div>
      <div className="tw:mb-[4px] tw:text-center">(See Rule 7 of Customs Valuation (Determination of Value of Export Goods) Rules, 2007)</div>
      <SbLine job={job} />
      <NumberedLines lines={[
        ['1.', 'Shipping Bill No. & Date', joinText([sbNoOf(job), sbDateOf(job)], ' dt ')],
        ['2.', 'Nature of Transaction', `Sale ${box(!nature || nature.startsWith('S'))}  Sale on Consignment ${box(nature.startsWith('C'))}  Gift ${box(nature.startsWith('G'))}  Sample ${box(nature.startsWith('SA'))}  Other ${box(nature.startsWith('O'))}`],
        ['3.', 'Method of Valuation (see Export Valuation Rules)', 'Rule 3 [ ]  Rule 4 [ ]  Rule 5 [ ]  Rule 6 [ ]'],
        ['4.', 'Whether seller and buyer are related', `Yes ${box(/^Y/i.test(typed(invoice.buyerSellerRelated)))}  No ${box(!/^Y/i.test(typed(invoice.buyerSellerRelated)))}`],
        ['5.', 'If yes, whether relationship has influenced the price', 'Yes [ ]  No [ ]'],
        ['6.', 'Terms of Payment', joinText([invoice.pymtNature, invoice.pymtPeriod ? invoice.pymtPeriod + ' days' : ''], ' / ')],
        ['7.', 'Terms of Delivery', invoice.contractType || invoice.natureOfContract || ''],
        ['8.', 'Previous exports of identical / similar goods, if any', ''],
        ['9.', 'Any other relevant information (attach separate sheet, if necessary)', ''],
      ]} />
      <div className="tw:mt-[8px] tw:font-bold">10. DECLARATION:</div>
      <p>1. I/We hereby declare that the information furnished above is true, complete and correct in every respect.</p>
      <p>2. I/We also undertake to bring to the notice of proper officer any particulars which subsequently come to my/our knowledge which will have bearing on a valuation.</p>
      <SignatureBlock left={`Authorised Signatory - for ${job.shipperName || 'the Exporter'}`} right="Place / Date" />
    </ReportPage>
  );
}

/** iCAFFE "Declaration": the exporter's declaration with the documents enclosed. */
export function SbDeclarationReport({ d }) {
  const job = d || {};
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px]">DECLARATION</ReportTitle>
      <SbLine job={job} />
      <ol className="tw:mt-[8px] tw:pl-[18px]">
        <li>I/We declare that the particulars given herein above are true, correct and complete.</li>
        <li>I/We enclose herewith copies of the following documents*: (1) Invoice / Invoice cum packing list (2) Quota / Inspection certificates (3) Others (specify): ____________________</li>
        <li>I/We undertake to abide by the provisions of Foreign Exchange Management Act, 1999, as amended from time to time, including realisation or repatriation of foreign exchange to or from India.</li>
        <li>I declare that I have not claimed or shall not claim Credit / Rebate / Refund / Reimbursement of these specific state levies under any other mechanism and I am eligible for the rate and rebate claimed for. Further, I declare that an Internal Complaints Committee (ICC), where applicable, in pursuance of the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013 has been constituted.</li>
      </ol>
      <p className="tw:text-[11px]">* To be submitted with the export goods in the warehouse.</p>
      <NumberedLines lines={[['', 'Name of the Exporter', job.shipperName || ''], ['', 'Name of Customs Broker', brokerOf(job)]]} />
      <SignatureBlock left="Signature" right="Dated" />
    </ReportPage>
  );
}

/** iCAFFE "Carting Slip": details for obtaining the carting slip at the terminal. */
export function CartingSlipReport({ d, items }) {
  const job = d || {};
  const firstItem = (items || [])[0] || {};
  const fobInr = (items || []).reduce((sum, item) => sum + itemFobInr(item), 0);
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px]">Details for Obtaining Carting Slip</ReportTitle>
      <NumberedLines lines={[
        ['', 'Date', ''],
        ['', 'Shipping Bill No', sbNoOf(job)],
        ['', 'C.H.A. Name / Code', joinText([brokerOf(job), job.chaNo], ' / ')],
        ['', 'Exporter Name / Address', joinText([job.shipperName, exporterAddressOf(job)], ' - ')],
        ['', 'Consignee Name / Address', joinText([job.consigneeName, consigneeAddressOf(job)], ' - ')],
        ['', 'Invoice No. / Date', invoiceListOf(job)],
        ['', 'Marks & Nos', marksOf(job)],
        ['', 'RITC No', firstItem.ritc || ''],
        ['', 'Total Packages', joinText([job.autoField_14 || job.totalPackages, packageUnitOf(job)], ' ')],
        ['', 'Description of Cargo', firstItem.desc || firstItem.description || ''],
        ['', 'Net Wt / Gross Wt', joinText([weightOf(job.autoField_19 || job.netWeight, job.grWtUnit), weightOf(job.autoField_18 || job.grossWeight, job.grWtUnit)], ' / ')],
        ['', 'Country of Destination', job.destCountryName || job.destCountryCode || ''],
        ['', 'Port of Discharge', job.discPortName || job.discPortCode || ''],
        ['', 'Shipping Line / Airline', job.carrierName || ''],
        ['', 'FOB Value (INR)', fobInr ? formatAmount(fobInr) : '0'],
        ['', 'Consignment No (MAWB / HAWB)', joinText([job.autoField_22 || job.mawbNo, job.autoField_24 || job.hawbNo], ' / ')],
        ['', 'Job No / Job Date', joinText([job.jobNo, toSlashDate(job.jobDate)], ' / ')],
        ['', 'Initials', ''],
      ]} />
    </ReportPage>
  );
}

// the exporter / consignee / shipment block of the packing list and the certificate of origin
function PartiesBlock({ job, title }) {
  const invoice = (job.invoices || [])[0] || {};
  return (
    <ReportTable>
      <ReportBody>
        <ReportRow>
          <ReportCell className="tw:w-1/2 tw:align-top"><b>Exporter</b><br />{job.shipperName}<br />{exporterAddressOf(job)}</ReportCell>
          <ReportCell className="tw:w-1/2 tw:align-top"><b>{title}</b><br />Invoice No. & Date: {invoiceListOf(job)}<br />Buyer's Order No. & Date: {joinText([invoice.buyerOrderNo, toSlashDate(invoice.buyerOrderDate)], ' dt ')}</ReportCell>
        </ReportRow>
        <ReportRow>
          <ReportCell className="tw:align-top"><b>Consignee</b><br />{job.consigneeName}<br />{consigneeAddressOf(job)}<br />{job.consigneeCountry || ''}</ReportCell>
          <ReportCell className="tw:align-top">Country of Origin of Goods: India<br />Country of Final Destination: {job.destCountryName || job.destCountryCode || ''}</ReportCell>
        </ReportRow>
        <ReportRow>
          <ReportCell>Vessel / Flight No: {job.flightNo || job.vesselName || ''} &nbsp; Port of Loading: {job.loadingPortName || job.loadingPortCode || job.customsPortName || ''}</ReportCell>
          <ReportCell>Port of Discharge: {job.discPortName || job.discPortCode || ''} &nbsp; Final Destination: {job.destPortName || job.destPortCode || ''}</ReportCell>
        </ReportRow>
      </ReportBody>
    </ReportTable>
  );
}

const goodsHeadings = ['Marks & Nos / Container Nos', 'No. & Kind of Pkgs', 'Description of Goods', 'Quantity'];

/** iCAFFE "Packing List". */
export function PackingListReport({ d, items }) {
  const job = d || {};
  const list = items || [];
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px]">Packing List</ReportTitle>
      <PartiesBlock job={job} title="Packing List" />
      <ReportTable className="tw:mt-[6px]">
        <ReportTableHeader><ReportRow>{[...goodsHeadings, 'Net Wt.', 'Gross Wt.'].map((heading) => <ReportHeadCell key={heading}>{heading}</ReportHeadCell>)}</ReportRow></ReportTableHeader>
        <ReportBody>
          {list.map((item, index) => (
            <ReportRow key={index}>
              <ReportCell>{index === 0 ? marksOf(job) : ''}</ReportCell>
              <ReportCell>{index === 0 ? joinText([job.autoField_14 || job.totalPackages, packageUnitOf(job)], ' ') : ''}</ReportCell>
              <ReportCell>{item.desc || item.description}</ReportCell>
              <ReportCell align="right">{joinText([formatAmount(item.qty, 3), item.unit || item.uqc], ' ')}</ReportCell>
              <ReportCell align="right">{index === 0 ? weightOf(job.autoField_19 || job.netWeight, job.grWtUnit) : ''}</ReportCell>
              <ReportCell align="right">{index === 0 ? weightOf(job.autoField_18 || job.grossWeight, job.grWtUnit) : ''}</ReportCell>
            </ReportRow>
          ))}
          {list.length === 0 && <EmptyRow colSpan={6} text="No item in this job" />}
        </ReportBody>
      </ReportTable>
      <p className="tw:mt-[8px]"><b>Declaration:</b> We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.</p>
      <NumberedLines lines={[['', 'IE Code No.', job.shipperIec || job.ieCode || ''], ['', 'BIN No.', job.panNo || '']]} />
      <SignatureBlock left="Authorised Signatory" right="Date" />
    </ReportPage>
  );
}

/** iCAFFE "Certificate Of Origin" (the plain one; the chamber copies are printed on their own pre-printed forms). */
export function CertificateOfOriginReport({ d, items }) {
  const job = d || {};
  const list = items || [];
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px]">Certificate of Origin</ReportTitle>
      <PartiesBlock job={job} title="No." />
      <ReportTable className="tw:mt-[6px]">
        <ReportTableHeader><ReportRow>{[...goodsHeadings, 'Value'].map((heading) => <ReportHeadCell key={heading}>{heading}</ReportHeadCell>)}</ReportRow></ReportTableHeader>
        <ReportBody>
          {list.map((item, index) => (
            <ReportRow key={index}>
              <ReportCell>{index === 0 ? marksOf(job) : ''}</ReportCell>
              <ReportCell>{index === 0 ? joinText([job.autoField_14 || job.totalPackages, packageUnitOf(job)], ' ') : ''}</ReportCell>
              <ReportCell>{item.desc || item.description}</ReportCell>
              <ReportCell align="right">{joinText([formatAmount(item.qty, 3), item.unit || item.uqc], ' ')}</ReportCell>
              <ReportCell align="right">{formatAmount(item.totalFc || item.total)}</ReportCell>
            </ReportRow>
          ))}
          {list.length === 0 && <EmptyRow colSpan={5} text="No item in this job" />}
        </ReportBody>
      </ReportTable>
      <p className="tw:mt-[10px] tw:font-bold">CERTIFICATION</p>
      <p>It is hereby certified that to the best of our knowledge and belief the above mentioned goods are of Indian origin.</p>
      <SignatureBlock left="Signature of the Exporter" right="Certifying authority (signature and stamp)" />
    </ReportPage>
  );
}

/** iCAFFE "Form SDF - Front" (Appendix I, declaration under the Foreign Exchange Management Act, 1999). */
export function FormSdfFrontReport({ d, items }) {
  const job = d || {};
  const fobInr = (items || []).reduce((sum, item) => sum + itemFobInr(item), 0);
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[2px]">Appendix - 1 &nbsp; FORM SDF</ReportTitle>
      <SbLine job={job} />
      <div className="tw:mt-[6px] tw:font-bold">Declaration under Foreign Exchange Management Act, 1999:</div>
      <p>I / We <b>{job.shipperName || '____________'}</b> (name of exporters) do hereby declare as follows:</p>
      <ol className="tw:pl-[18px]">
        <li>I/We declare that I/We am/are the SELLER/CONSIGNOR of the goods in respect of which this declaration is made and that the particulars given above are true and that: *(a) The value as contracted with the buyer is the same as the full export value declared overleaf. *(b) The full export value of the goods is not ascertainable at the time of export and that the value declared is that which I/We, having regard to the prevailing market conditions, expect to receive on the sale of goods in the overseas market.</li>
        <li>I/We undertake that I/We will deliver to the bank named herein ____________________ the foreign exchange representing the full export value of the goods on or before ________ @ in the manner specified in the Regulations made under the Act.</li>
        <li>I/We further declare that I/We am/are resident of India and I/We have a place of business in India.</li>
        <li>I/We am/are OR am/are not in the Caution List of the Reserve Bank of India.</li>
      </ol>
      <NumberedLines lines={[['', 'FOB Value Rs', fobInr ? formatAmount(fobInr) : ''], ['', 'Address', exporterAddressOf(job)]]} />
      <SignatureBlock left={`FOR ${job.shipperName || 'the Exporter'} (Signature of the Exporter)`} right="Date" />
      <ReportFootnote>* Strike out whichever is not applicable. @ State the appropriate date of delivery, which must be within the period the Reserve Bank of India allows from the date of shipment.</ReportFootnote>
    </ReportPage>
  );
}

/** iCAFFE "Form SDF - Back": the space for the authorised dealer and the Reserve Bank of India. */
export function FormSdfBackReport() {
  const heads = ['Date of', 'Date of Receipt', 'Currency', 'Credit to Nostro Account in (Country)', 'Debit to NR Rupee Account of a Bank in (Country)', 'Period of R Return with which the realisation has been reported to RBI', 'Held with'];
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px]">Form SDF - Back</ReportTitle>
      <p>Any other manner of receipt (specify): ......................................................................</p>
      <div className="tw:mt-[6px] tw:font-bold">FOR AUTHORISED DEALER'S USE</div>
      <p>*Indicate (P) in box applicable: (i) Negotiation (ii) Receipt for Collection (iii) Bill No. ..........</p>
      <p>*Type of bill: (i) DA (ii) DP (iii) Others ........ (specify) &nbsp; *Type of shipment: (i) Firm Sale Contract (ii) Consignment Basis (iii) Others ........ (specify)</p>
      <p>The SDF form was included in the statement sent to Reserve Bank with the R Return for the fortnight ending ........ sent on ........</p>
      <p>We certify and confirm that we have received the total amount of ................ as under being the proceeds of exports declared on this form.</p>
      <NumberedGrid headings={heads} rows={[]} emptyText=" " />
      <SignatureBlock left="Stamp & Signature of authorised dealer" right="Date / Address" />
      <div className="tw:mt-[10px] tw:font-bold">SPACE FOR USE OF RESERVE BANK OF INDIA</div>
      <ReportFootnote>** Write the name of the concerned Indian authorised dealer branch.</ReportFootnote>
    </ReportPage>
  );
}

/** iCAFFE "Job Audit Trail" (Job Creation and Modification Detail): who made and changed the job, its invoices and items. */
export function JobAuditTrailReport({ d, items }) {
  const job = d || {};
  const when = (value) => (value ? new Date(value).toLocaleString('en-IN') : '');
  const by = (row) => row.createdByName || row.createdBy || row.enterBy || '';
  const changedBy = (row) => row.updatedByName || row.updatedBy || row.modifiedBy || '';
  const block = (title, headings, rows) => (
    <>
      <div className="tw:mt-[8px] tw:mb-[3px] tw:font-bold">{title}</div>
      <ReportTable>
        <ReportTableHeader><ReportRow>{headings.map((heading) => <ReportHeadCell key={heading}>{heading}</ReportHeadCell>)}</ReportRow></ReportTableHeader>
        <ReportBody>
          {rows.map((cells, index) => <ReportRow key={index}>{cells.map((cell, column) => <ReportCell key={column}>{cell}</ReportCell>)}</ReportRow>)}
          {rows.length === 0 && <EmptyRow colSpan={headings.length} text="-" />}
        </ReportBody>
      </ReportTable>
    </>
  );
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px]">Job Audit Trail</ReportTitle>
      {block('Job Creation and Modification Detail', ['Job No', 'Job Date', 'Created By', 'Created Date', 'Modified By', 'Modified Date'],
        [[job.jobNo || '', toSlashDate(job.jobDate), by(job), when(job.createdAt), changedBy(job), when(job.updatedAt)]])}
      {block('Invoice Creation and Modification Detail', ['Job No', 'Job Date', 'Inv No', 'Created By', 'Created Date', 'Modified By', 'Modified Date'],
        (job.invoices || []).map((invoice) => [job.jobNo || '', toSlashDate(job.jobDate), invoiceNoOf(invoice), by(invoice), when(invoice.createdAt), changedBy(invoice), when(invoice.updatedAt)]))}
      {block('Item Creation and Modification Detail', ['Job No', 'Job Date', 'Inv No', 'Item No', 'Created By', 'Created Date', 'Modified By', 'Modified Date'],
        (items || []).map((item, index) => [job.jobNo || '', toSlashDate(job.jobDate), invoiceSrOf(item), itemSrOf(item, index), by(item), when(item.createdAt), changedBy(item), when(item.updatedAt)]))}
      {block('Job Submitted Detail', ['Submit User By', 'Submit By', 'Submit Date', 'Transfer Mode'],
        job.submittedAt || job.icegateSubmittedAt ? [[job.submittedByName || job.submittedBy || '', job.icegateUser || '', when(job.submittedAt || job.icegateSubmittedAt), job.transferMode || 'ICEGATE']] : [])}
      <ReportFootnote>From the dates and users the job keeps; a box the job has no record for stays empty.</ReportFootnote>
    </ReportPage>
  );
}

// ---- the declaration appendices (fixed text with the S/B and the exporter filled in)

function DeclarationSheet({ title, subtitle, job, intro = 'Do hereby declare as follows:', points, footer }) {
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[2px]">{title}</ReportTitle>
      {subtitle && <div className="tw:mb-[6px] tw:text-center">{subtitle}</div>}
      <SbLine job={job} />
      <p className="tw:mt-[8px]">I/We <b>{job.shipperName || '____________'}</b> {intro}</p>
      <ol className="tw:pl-[18px]">{points.map((point, index) => <li key={index} className="tw:mb-[3px]">{point}</li>)}</ol>
      {footer}
      <NumberedLines lines={[['', 'Name of Exporter', job.shipperName || ''], ['', 'Address', exporterAddressOf(job)]]} />
      <SignatureBlock left="(Signature of the Exporter)" right="Date" />
      <ReportFootnote>* Strike out whichever is not applicable.</ReportFootnote>
    </ReportPage>
  );
}

const marketValueTable = (job, items) => (
  <NumberedGrid
    headings={['Sr. No.', 'Item No.', 'Inv No.', 'Market Value']}
    rows={(items || []).map((item, index) => [index + 1, itemSrOf(item, index), invoiceSrOf(item), ''])}
    emptyText="No item in this job"
  />
);

/** iCAFFE "Appendix - II (DEEC Declaration)". */
export function AppendixIIReport({ d }) {
  return (
    <DeclarationSheet title="APPENDIX - II" subtitle="DEEC DECLARATION (to be filed for export of goods under DEEC scheme)" job={d || {}} points={[
      '*(A) That the export goods have not been manufactured by availing the procedure under rule 12(1)(b) / 13(1)(b) of the Central Excise Rules, 1944. OR *(B) That the export goods have not been manufactured by availing the procedure under rule 12(1)(b) / 13(1)(b) of the Central Excise Rules, 1944, in respect of the materials permitted to be imported duty free under the relevant advance licence, except the benefit under Notification No. 19/94-CE(NT) dated 22.9.94. OR *(C) That the export goods have been manufactured by availing the procedure under rule 12(1)(b) / 13(1)(b) of the Central Excise Rules, 1944.',
      '*(A) The export against this shipping bill is being made directly by the advance licence holder. OR *(B) The export against this shipping bill is being made by third party(s) and a contractual agreement in this regard exists between the advance licence holder and the third party. All export documents are signed by both the advance licence holder and the exporter; in the event of any fraud, both will be severally and jointly responsible for such fraud and liable for penal action.',
    ]} />
  );
}

/** iCAFFE "Annexure - III (Drawback / DEEC)". */
export function AnnexureIIIReport({ d, items }) {
  const job = d || {};
  return (
    <DeclarationSheet title="ANNEXURE - III" subtitle="DRAWBACK / DEEC DECLARATION (to be filed for export goods under claim for drawback)" job={job} points={[
      'That the quality and specification of the goods as stated in this shipping bill are in accordance with the terms of the export contract entered into with the buyer / consignee in pursuance of which the goods are being exported.',
      'That we are not claiming benefit under the Engineering Products Export (Replenishment of Iron and Steel Intermediates) Scheme notified vide Ministry of Commerce Notification No. 539 RE/92-97 dated 1.3.95.',
      'That there is no change in the manufacturing formula and in the quantum per unit of the imported material or components utilised in the manufacture of the export goods, and that the materials or components which have been stated in the application under rule 6 or 7 of the Drawback Rules, 1995 to have been imported continue to be so imported and are not obtained from indigenous sources.',
      '(A) That the export goods have not been manufactured by availing the procedure under rule 12(1)(b) / 13(1)(b) of the Central Excise Rules, 1944. OR (B) That the export goods have been manufactured by availing that procedure, but we are / shall be claiming drawback on the basis of a special brand rate in terms of rule 6 of the Drawback Rules, 1995.',
      '(A) That the goods are not manufactured and/or exported in discharge of export obligation against an advance licence issued under the Duty Exemption Scheme (DEEC). OR (B) That the goods are manufactured and are being exported in discharge of export obligation under the DEEC in terms of Notification No. 79/95-Cus or 80/95-Cus both dated 31.3.95 or 31/97 dated 1.4.97, but I/We are claiming drawback of only the Central Excise portion of the duties on inputs specified in the drawback schedule. OR (C) That the goods are manufactured and are being exported in discharge of export obligation under the DEEC but I/We are claiming the brand rate of drawback fixed under rule 6.',
      'That the goods are not manufactured and/or exported after availing of the facility under the Passbook Scheme.',
      'That the goods are not manufactured and/or exported by a unit licensed as a 100% Export Oriented Unit in terms of the Import and Export Policy in force.',
      'That the goods are not manufactured and/or exported by a unit situated in any Free Trade Zone / Export Processing Zone or any other such zone.',
      'That the goods are not manufactured partly or wholly in bond under section 65 of the Customs Act, 1962.',
      'That the present market value of the goods is as follows (table below).',
      'That the export value of the goods covered by this shipping bill is not less than the total value of all imported materials used in the manufacture of such goods.',
      'That the market price of the goods being exported is not less than the drawback amount being claimed.',
    ]} footer={marketValueTable(job, items)} />
  );
}

/** iCAFFE "Annexure - D (DEPB Declaration)". */
export function AnnexureDReport({ d, items }) {
  const job = d || {};
  return (
    <DeclarationSheet title="ANNEXURE - D" subtitle="DEPB DECLARATION" job={job} points={[
      'That the quality and specification of the goods as stated in this shipping bill are in accordance with the terms of the export contract entered into with the buyer / consignee in pursuance of which the goods are being exported.',
      'That I/We are not claiming benefits under the Engineering Products Export (Replenishment of Iron and Steel Intermediates) Scheme notified vide Ministry of Commerce Notification No. 539 RE/92-97 dated 01.03.95.',
      'That the goods are being exported under the DEPB scheme.',
      'That I/We shall not claim any benefit of an advance licence under the DEEC scheme in respect of exports made against this shipping bill.',
      'That I/We shall not claim any duty drawback in respect of goods exported under this shipping bill.',
      'That I/We shall not claim conversion of this shipping bill into a duty drawback shipping bill and/or DEEC shipping bill.',
      'That I/We shall not claim credit in respect of additional duty of customs debited from the DEPB credit.',
      'That the goods are not manufactured and/or exported by a unit licensed as a 100% Export Oriented Unit in terms of the Import and Export Policy in force.',
      'That the goods are not manufactured and/or exported by a unit situated in any Free Trade Zone / Export Processing Zone or any such zone.',
      'That the goods are not manufactured partly or wholly in bond under section 65 of the Customs Act, 1962.',
      'That the present market value of the goods under export is as follows (table below).',
      'That the benefit under the DEPB scheme in respect of goods being exported under this shipping bill does not exceed 50% of the present market value of the goods being exported.',
      'That I/We undertake to repatriate the export proceeds within the period mentioned in the SDF declaration and submit the bank realisation certificate as required, or will pay back an amount equal to the DEPB credit against this shipping bill.',
    ]} footer={marketValueTable(job, items)} />
  );
}

/** iCAFFE "Annexure - IV" (Appendix IV, DEPB declaration on Modvat). */
export function AppendixIVReport({ d }) {
  return (
    <DeclarationSheet title="APPENDIX - IV" subtitle="(Declaration to be filed in respect of goods for which drawback under the S.S. Nos. listed in the schedule has been claimed)" job={d || {}} points={[
      '* That no Modvat facility has been availed for any of the inputs used in the manufacture of the export products.',
      '* That the goods are being exported under bond or claim for rebate of Central Excise duty, and a certificate from the concerned Superintendent of Central Excise in charge of the factory of production, to the effect that the Modvat facility has not been availed for the goods under export, is enclosed (drawback as per schedule is applicable).',
    ]} />
  );
}

/** iCAFFE "Annexure - V" (Appendix V, OTS cans). */
export function AppendixVReport({ d }) {
  return (
    <DeclarationSheet title="APPENDIX - V" subtitle="[Declaration to be filed in respect of goods under S.S. Nos. 03.01, 04.01, 07.01, 08.01, 09.01, 16.01, 17.01, 18.01, 19.01, 20.01, 20.10, 20.15, 21.01]" job={d || {}} points={[
      '* That the OTS cans used in the packing of the export goods have not suffered any Central Excise duty and no CENVAT credit has been availed for any of the inputs used in the manufacture of the export products [drawback as per schedule is admissible].',
      '* That the OTS cans used in the packing of the export goods have suffered Central Excise duty, no CENVAT credit has been availed for any of the inputs used in the manufacture of the export products, and certificates to this effect from the Superintendent of Central Excise and evidence of payment of duty are enclosed. The Customs portion of the drawback has been claimed as per schedule and the Central Excise portion equal to the duty actually suffered, Rs. ________ per kg of net weight of the OTS, is being claimed [drawback as per schedule plus excise duty suffered on OTS cans is permissible].',
    ]} />
  );
}

/** iCAFFE "Annexure - VI" (Appendix VI, S.S. No. 30.01). */
export function AppendixVIReport({ d }) {
  return (
    <DeclarationSheet title="APPENDIX - VI" subtitle="[Declaration to be filed in respect of goods of S.S. No. 30.01]" job={d || {}} intro="" points={[
      'Declare that mercury free hydrochloric acid (not exceeding the limit of 0.02 ppm of mercury in hydrochloric acid) has been used in the manufacture of the export product and a certificate from the Superintendent of Central Excise in this regard is enclosed.',
    ]} />
  );
}

/** iCAFFE "Annexure - VII" (Appendix VII, imported HR steel). */
export function AppendixVIIReport({ d }) {
  return (
    <DeclarationSheet title="APPENDIX - VII" subtitle="[Declaration to be filed in respect of drawback claims for S.S. Nos. 72.01, 72.03, 72.07, 72.11, 84.38, 87.13 to 87.17, 87.19, 87.21 to 87.26, 87.43 and 87.44]" job={d || {}} intro="" points={[
      'Declare that the export products are made out of only imported HR steel strip / wide coils and such imported inputs are duty paid.',
    ]} />
  );
}

/** iCAFFE "Annexure - VIII" (Appendix VIII, duty-paid imported steel). */
export function AppendixVIIIReport({ d }) {
  return (
    <DeclarationSheet title="APPENDIX - VIII" subtitle="[Declaration to be filed in respect of drawback claims for S.S. Nos. 73.10, 73.18, 73.20, 73.24, 84.01 to 84.06, 84.49, 84.50, 84.60, 84.61, 87.12]" job={d || {}} intro="" points={[
      'Declare that duty paid imported steel has been used in the manufacture of the export product, and a declaration to this effect is made on the shipping bill and invoice, and a certificate from the Superintendent of Central Excise in charge of the factory of production to this effect is enclosed.',
    ]} />
  );
}

/** iCAFFE "Annexure - I": declaration for availing the all industry rates of drawback. */
export function AnnexureIReport({ d, items }) {
  const job = d || {};
  const firstItem = (items || [])[0] || {};
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[2px]">Annexure - I</ReportTitle>
      <div className="tw:mb-[6px] tw:text-center">DECLARATION TO BE GIVEN BY MANUFACTURING EXPORTER OR MERCHANT EXPORTER WITH SUPPORTING MANUFACTURERS FOR AVAILING ALL INDUSTRY RATES OF DRAWBACK</div>
      <NumberedLines lines={[
        ['1', 'Description of the Goods', firstItem.desc || firstItem.description || ''],
        ['2', 'Invoice No. & Date', invoiceListOf(job)],
        ['3', 'Name and address of the exporter along with the name of the jurisdictional Central Excise Commissionerate / Division / Range', joinText([job.shipperName, exporterAddressOf(job)], ' - ')],
        ['4', 'Name of the supporting manufacturer(s) / job worker(s) along with the jurisdictional Central Excise Commissionerate / Division / Range', ''],
        ['5', 'Address of the manufacturing unit(s) / job work premises', job.factoryAddress || ''],
      ]} />
      <p className="tw:mt-[8px]">We, <b>{job.shipperName || '____________'}</b>, exporters of the above mentioned goods, hereby declare that:</p>
      <ol className="tw:pl-[18px]" type="a">
        <li>We are not registered with the Central Excise authorities.</li>
        <li>We have not paid any Central Excise duty on these goods, and</li>
        <li>We have not availed of the CENVAT facility under the CENVAT Credit Rules, 2001 or any notification issued thereunder, and</li>
        <li>We have not authorised any supporting manufacturer / job worker to pay excise duty and discharge the liabilities and comply with the provisions of the Central Excise (No. 2) Rules, 2001 under the proviso to rule 4(3) of the said Rules.</li>
      </ol>
      <p>We also undertake that in case it is discovered that the CENVAT facility has been availed by us or by our supporting manufacturers in respect of these export goods, we shall return the excess drawback paid to us on the basis of the above declaration.</p>
      <SignatureBlock left={`FOR ${job.shipperName || 'the Exporter'} - Authorised Signatory`} right="Date" />
    </ReportPage>
  );
}
