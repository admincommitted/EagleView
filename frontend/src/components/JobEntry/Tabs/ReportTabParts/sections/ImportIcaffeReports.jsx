// The Bill of Entry reports iCAFFE prints and EagleView did not have yet, laid out as iCAFFE's own (read from its
// reports opened for no job, 21-Dec-2026): Annexure 1 (valuation declaration form), the importer's declaration,
// the documents declaration, the service-centre Master Details, item descriptions, anti-dumping and re-import
// particulars and the job audit trail. Every report reads the job on the screen only.
import { computeItemDuty } from '../../ItemGridTabParts/helpers';
import { formatAmount, invoiceNoOf, itemDescriptionOf, itemInvoiceSr, itemNoOf, parseJsonObject, toDmy } from './reportFormat';
import {
  ReportBody, ReportCell, ReportFootnote, ReportHeadCell, ReportLabelCell, ReportPage, ReportRow, ReportTable, ReportTableHeader, ReportTitle,
} from '../reportTable';
import { ReportJobHeader } from './SimpleReports';

const typed = (value) => String(value ?? '').trim();
const joinText = (parts, separator = ', ') => parts.map(typed).filter(Boolean).join(separator);
const importerOf = (job) => job.nameOfImporter || job.autoField_4 || '';
const iecOf = (job) => job.iecCode || job.autoField_5 || '';
const importerAddressOf = (job) => joinText([job.address1, job.address2, job.city, job.state, job.pin]);
const invoiceDateOf = (invoice) => toDmy(invoice.invDate || invoice.invoiceDate);
const invoicesOf = (job) => job.invoices || [];
const invoiceListOf = (job) => joinText(invoicesOf(job).map((invoice) => joinText([invoiceNoOf(invoice), invoiceDateOf(invoice)], ' dt ')));
const brokerOf = (job) => job.chaName || 'COMMITTED CARGO CARE LTD.';
const yesNo = (on) => (on ? 'Yes' : 'No');
const transportDocOf = (job) => joinText([job.mawbNo || job.mawbblNo, toDmy(job.mawbDate), job.hawbNo || job.hawbhblNo ? `HAWB ${job.hawbNo || job.hawbhblNo}` : ''], ' / ');
const igmOf = (job) => joinText([job.igmNumber || job.igmNo, toDmy(job.igmDate)], ' dt ');

// [no, label, value] lines; a value of null prints the label alone across the line
function NumberedLines({ lines }) {
  return (
    <ReportTable>
      <ReportBody>
        {lines.map(([no, label, value], index) => (
          <ReportRow key={index}>
            <ReportLabelCell className="tw:w-[6%] tw:text-center">{no}</ReportLabelCell>
            {value === null
              ? <ReportCell colSpan={2}>{label}</ReportCell>
              : <><ReportLabelCell className="tw:w-[42%]">{label}</ReportLabelCell><ReportCell>{value}</ReportCell></>}
          </ReportRow>
        ))}
      </ReportBody>
    </ReportTable>
  );
}

const Signature = ({ left = 'Signature of Importer', right = 'Place / Date' }) => (
  <ReportTable className="tw:mt-[26px]">
    <ReportBody>
      <ReportRow>
        <ReportCell look="bare" className="tw:w-1/2 tw:border-t tw:border-solid tw:border-black tw:pt-[24px] tw:text-center">{left}</ReportCell>
        <ReportCell look="bare" className="tw:w-1/2 tw:border-t tw:border-solid tw:border-black tw:pt-[24px] tw:text-center">{right}</ReportCell>
      </ReportRow>
    </ReportBody>
  </ReportTable>
);

function Grid({ headings, rows, emptyText }) {
  return (
    <ReportTable>
      <ReportTableHeader><ReportRow>{headings.map((heading) => <ReportHeadCell key={heading}>{heading}</ReportHeadCell>)}</ReportRow></ReportTableHeader>
      <ReportBody>
        {rows.map((cells, index) => <ReportRow key={index} className="tw:break-inside-avoid">{cells.map((cell, column) => <ReportCell key={column}>{cell}</ReportCell>)}</ReportRow>)}
        {rows.length === 0 && <ReportRow><ReportCell colSpan={headings.length} align="center">{emptyText}</ReportCell></ReportRow>}
      </ReportBody>
    </ReportTable>
  );
}

const chargeOf = (invoice, ...keys) => {
  const key = keys.find((name) => typed(invoice[name]));
  return key ? invoice[key] : '';
};

/**
 * iCAFFE "Annexure-1 Declaration With / Without Values": the valuation declaration form (Rule 10 of the Customs
 * Valuation Rules, 1988), one form per invoice. Without values, only the parties and the transport details are filled.
 */
export function Annexure1DeclarationReport({ jobData, items, withValues = true }) {
  const job = jobData || {};
  const invoices = invoicesOf(job).length ? invoicesOf(job) : [{}];
  const description = joinText((items || []).slice(0, 3).map(itemDescriptionOf), '; ');
  return invoices.map((invoice, index) => {
    const value = (filled) => (withValues ? filled : '');
    return (
      <ReportPage key={index} className={index ? 'tw:break-before-page' : ''}>
        <ReportTitle className="tw:mb-[2px]">ANNEXURE 1 - DECLARATION FORM</ReportTitle>
        <div className="tw:mb-[4px] tw:text-center">(See Rule 10 of Customs Valuation Rules, 1988)</div>
        <p className="tw:text-[11px]">Note: This declaration shall not be required for goods imported as passengers' baggage, goods imported for personal use up to value of Rs 1000/-, samples of no commercial value or where the goods are subject to specific rate of duty.</p>
        <NumberedLines lines={[
          ['1', "Importer's Name and Address", joinText([importerOf(job), importerAddressOf(job)], ' - ')],
          ['2', "Supplier's Name and Address", joinText([invoice.supplierName || job.supplierName, invoice.supplierAddress1, invoice.supplierCountry])],
          ['3', 'Name and Address of the Agent, if any', joinText([invoice.brokerName, invoice.brokerAddress1, invoice.brokerCountry])],
          ['4', 'Description of Goods', description],
          ['5', 'Country of Origin', job.countryOfOriginName || job.countryOfOrigin || ''],
          ['6', 'Port of Shipment', job.portOfShipmentName || job.portOfShipment || ''],
          ['7', 'AWB / BL Number and Date', transportDocOf(job)],
          ['8', 'IGM Number and Date', igmOf(job)],
          ['9', 'Contract Number and Date', joinText([invoice.contractNumber, toDmy(invoice.contractDate)], ' dt ')],
          ['10', 'Nature of Transaction (Sale, Consignment, Hire, Gift, etc.)', value(invoice.natureOfTransaction || '')],
          ['11', 'Invoice Number and Date', joinText([invoiceNoOf(invoice), invoiceDateOf(invoice)], ' dt ')],
          ['12', 'Invoice Value', value(joinText([invoice.currency || invoice.invoiceCurrency, typed(invoice.invValue || invoice.invoiceValue) ? formatAmount(invoice.invValue || invoice.invoiceValue) : ''], ' '))],
          ['13', 'Terms of Payment', value(invoice.paymentTerms || '')],
          ['14', 'Currency of Payment', value(invoice.currency || invoice.invoiceCurrency || '')],
          ['15', 'Exchange Rate', value(invoice.exRate || invoice.exchangeRate || '')],
          ['16', 'Terms of Delivery', value(invoice.terms || invoice.termsOfInvoice || '')],
          ['17', 'Relationship between Buyer and Seller [Rule 2(2)]', value(/^Y/i.test(typed(invoice.buyerSellerRelationship)) ? 'RELATED' : 'NOT RELATED')],
          ['18', 'If related, what is the basis of declared value', ''],
          ['19', 'Conditions or restrictions attached with the sale', ''],
          ['20', 'Valuation method applicable (see Rules 4 to 8)', ''],
          ['21', 'Cost and services not included in the invoice value (Rule 9)', null],
          ['(a)', 'Brokerage and commissions', value(chargeOf(invoice, 'agencyCommission'))],
          ['(b)', 'Cost of containers', ''],
          ['(c)', 'Packaging cost', ''],
          ['(d)', 'Cost of goods and services supplied by the buyer', ''],
          ['(e)', 'Royalties and licence fees', ''],
          ['(f)', 'Value of proceeds which accrue to seller', ''],
          ['(g)', 'Freight', value(chargeOf(invoice, 'freightValue', 'freight', 'freightRate'))],
          ['(h)', 'Insurance', value(chargeOf(invoice, 'insuranceValue', 'insurance', 'insuranceRate'))],
          ['(i)', 'Loading, unloading, handling charges', value(chargeOf(invoice, 'loadingCharges', 'loadRate'))],
          ['(j)', 'Landing charges', value('1 %')],
          ['(k)', 'Miscellaneous charges, if any', value(chargeOf(invoice, 'miscCharges', 'misc', 'miscChargesRate'))],
          ['22', 'Assessable Value in Rs', ''],
          ['23', 'Previous imports of identical / similar goods, if any: (a) Bill of Entry Number and Date (b) IGM Number and Date', ''],
          ['24', 'Any other relevant information (attach separate sheet, if necessary)', invoice.otherRelevantInform || ''],
        ]} />
        <div className="tw:mt-[8px] tw:font-bold">DECLARATION</div>
        <p>1. I/We hereby declare that the information furnished above is true, complete and correct in every respect.</p>
        <p>2. I/We also undertake to bring to the notice of the proper officer any particulars which subsequently come to my/our knowledge which will have a bearing on valuation.</p>
        <Signature />
        <div className="tw:mt-[10px] tw:font-bold">FOR CUSTOMS HOUSE USE</div>
        <NumberedLines lines={[
          ['1', 'Bill of Entry Number and Date', joinText([job.beNo, toDmy(job.beDate)], ' dt ')],
          ['2', 'Valuation method applied (see Rules 4 to 8)', ''],
          ['3', 'If declared value not accepted, brief reasons', ''],
          ['4', 'Reference number and date of any previous decisions / ruling', ''],
          ['5', 'Value assessed', ''],
        ]} />
        <ReportFootnote>The declaration form in duplicate, duly signed by the importer, should be attached with the original Bill of Entry.</ReportFootnote>
      </ReportPage>
    );
  });
}

/** iCAFFE "Import Declaration With / Without Values": the importer's declaration on the invoices and documents. */
export function ImportDeclarationReport({ jobData, withValues = true }) {
  const job = jobData || {};
  const blank = '____________';
  const fill = (text) => (withValues && typed(text) ? <b>{text}</b> : blank);
  const firstInvoice = invoicesOf(job)[0] || {};
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[2px]">DECLARATION</ReportTitle>
      <div className="tw:mb-[6px] tw:text-center">(To be signed by an Importer)</div>
      <p><b>*With C.H.A.</b> 1. I/We declare that the contents of invoice(s) No.(s) {fill(joinText(invoicesOf(job).map(invoiceNoOf)))} dated {fill(joinText(invoicesOf(job).map(invoiceDateOf)))} of M/s {fill(firstInvoice.supplierName || job.supplierName)} and of other documents relating to the goods covered by the said invoice(s) and presented herewith are true and correct in every respect.</p>
      <p><b>*OR Without C.H.A.</b> 1. I/We declare that the contents of this bill of entry for goods imported against Bill of Lading / AWB No. {fill(job.mawbNo || job.mawbblNo)} dated {fill(toDmy(job.mawbDate))} are in accordance with the invoice No. {fill(invoiceNoOf(firstInvoice))} dated {fill(invoiceDateOf(firstInvoice))} and other documents presented herewith. I/We also declare that the contents of the above mentioned invoice(s) and documents are true and correct in every respect.</p>
      <ol start={2} className="tw:pl-[18px]">
        <li>I/We declare that I/We have not received and do not know of any other documents or information showing a different price, value (including local payments whether as commission or otherwise), quantity or description of goods, and that if at any time hereafter I/We discover any information showing a different state of facts, I/We will immediately make the same known to the Commissioner of Customs.</li>
        <li>I/We declare that the goods covered by this bill of entry have been imported on an outright purchase / consignment account.</li>
        <li>I/We am/are not concerned with the suppliers / manufacturers as: (a) agent / distributor / indentor / branch / subsidiary / concessionaire, and (b) collaborator entitled to the use of trade mark, patent or design, (c) otherwise than as ordinary importers or buyers.</li>
        <li>I/We declare that the method of invoicing has not changed since the date on which my/our books of accounts and/or agreement with the suppliers were examined previously by the Custom House.</li>
      </ol>
      <p className="tw:text-[11px]">N.B.: Strike out whichever is inapplicable.</p>
      <Signature left={`Signature of Importer${withValues && importerOf(job) ? ' - ' + importerOf(job) : ''}`} right="Date" />
    </ReportPage>
  );
}

/** iCAFFE "Declaration" (and Complete Annexure Part 1): the documents enclosed, with the total assessable value and duty. */
export function ImportDocumentsDeclarationReport({ jobData, items }) {
  const job = jobData || {};
  const lines = (items || []).map((item) => computeItemDuty(item, invoicesOf(job), job));
  const totalOf = (key) => lines.reduce((sum, duty) => sum + (duty[key] || 0), 0);
  return (
    <ReportPage>
      <ReportJobHeader title="Declaration" jobData={job} />
      <p>Enclosed herewith the copies of the following import documents:</p>
      <ol className="tw:pl-[18px]"><li>INVOICE</li><li>PACKING LIST</li></ol>
      <p className="tw:text-[11px]">NOTE: Where the invoice contains more than one unit of item and more than one description of items, the UNIT PRICE of each item shall be mandatory.</p>
      <div className="tw:mt-[8px] tw:font-bold">DECLARATION</div>
      <p>I certify that the aforesaid declaration, the documents and the information contained therein are true and correct in all respects.</p>
      <NumberedLines lines={[['', 'Total Ass. Value', formatAmount(totalOf('av'))], ['', 'Total Duty (estimate)', formatAmount(totalOf('total'))]]} />
      <Signature left={`Name of the Importer / Authorised Customs House Agent: ${brokerOf(job)}`} right="Signature / Name of the Signatory / Stamp" />
    </ReportPage>
  );
}

/** iCAFFE "Master Details": Bill of Entry - Declaration Form for Service Centre. */
export function ImportMasterDetailsReport({ jobData }) {
  const job = jobData || {};
  const type = typed(job.importerType).toUpperCase();
  const beType = typed(job.boeType).toUpperCase();
  const firstInvoice = invoicesOf(job)[0] || {};
  const hss = /^Y/i.test(typed(firstInvoice.hss));
  return (
    <ReportPage>
      <NumberedLines lines={[['', 'Job No. / Job Date', joinText([job.jobNo, toDmy(job.jobDate)], ' / ')]]} />
      <ReportTitle className="tw:my-[6px]">BILL OF ENTRY - DECLARATION FORM FOR SERVICE CENTRE</ReportTitle>
      <NumberedLines lines={[
        ['1.', 'CHA Details', null],
        ['(a)', 'CHA Licence No.', job.chaCode || ''],
        ['(b)', 'Name', brokerOf(job)],
        ['(c)', 'Address of the CHA', ''],
        ['2.', 'Importer Particulars', null],
        ['(a)', 'Importer / Exporter Code', iecOf(job)],
        ['(b)', 'Branch Serial Number', job.branchSrNo || ''],
        ['(c)', 'Name of the Importer', importerOf(job)],
        ['(d)', 'Address', importerAddressOf(job)],
        ['(e)', 'Type of Importer', `Government Departments (G): ${yesNo(type === 'G')} | Government Undertakings (U): ${yesNo(type === 'U')} | Diplomatic / UN (O): ${yesNo(type === 'O')} | Others (P): ${yesNo(!['G', 'U', 'O'].includes(type))}`],
        ['(f)', 'Authorized Dealer Code of the Bank', job.adCode || ''],
        ['3.', 'Type of Bill of Entry', `Home Consumption: ${yesNo(!beType || beType === 'H')} | Warehouse: ${yesNo(beType === 'W')} | Ex-bond: ${yesNo(beType === 'X')}`],
        ['', 'Ex-bond details (Into Bond B/E No. / Date / Warehouse Code)', beType === 'X' ? joinText([job.whJobNo, job.warehouseCode], ' / ') : ''],
        ['(B)', 'Bill of Entry filing status', `Normal: ${yesNo(!/^Y/i.test(typed(job.kachchaBE || job.kachaBe)))} | Prior / Advance: as filed`],
        ['4.', 'High Sea Sale (HSS)', yesNo(hss)],
        ['', 'If HSS, high sea seller (IEC / branch / name / address)', hss ? joinText([firstInvoice.hssIec, firstInvoice.hssBranchSrNo, firstInvoice.hssName, firstInvoice.hssAddress1], ' / ') : ''],
        ['5.', 'Section 46 (I) Proviso Case', 'No'],
        ['6.', 'Special requests: First Check / Green Channel / Kachcha B/E / Extension u/s 48', `First Check: No | Green Channel: No | Kachcha B/E: ${yesNo(/^Y/i.test(typed(job.kachchaBE || job.kachaBe)))} | Extension: No`],
        ['7.', 'Other Details', null],
        ['(a)', 'Port of Shipment', joinText([job.portOfShipmentName, job.portOfShipment ? `(${job.portOfShipment})` : ''], ' ')],
        ['(b)', 'Country of Origin (if same for all goods)', joinText([job.countryOfOriginName, job.countryOfOrigin ? `(${job.countryOfOrigin})` : ''], ' ')],
        ['(c)', 'Country of Consignment', joinText([job.countryOfConsignmentName, job.countryOfConsignment ? `(${job.countryOfConsignment})` : ''], ' ')],
        ['(d)', 'IGM No. / Date', igmOf(job)],
        ['(e)', 'MAWB / BL and HAWB', transportDocOf(job)],
        ['(f)', 'Total Packages / Gross Weight', joinText([joinText([job.totalPkg || job.pkg, job.pkgType], ' '), joinText([job.grossWt, job.grossWtUnit], ' ')], ' / ')],
      ]} />
      <Signature left="Signature of Importer / CHA" right="Date" />
    </ReportPage>
  );
}

/** iCAFFE "Item Description": 18. Detailed description of each item. */
export function ItemDescriptionReport({ jobData, items }) {
  return (
    <ReportPage>
      <ReportJobHeader title="Item Details - 18. Detailed Description of Item" jobData={jobData} />
      <Grid
        headings={['Inv / Item', 'Detailed Description']}
        rows={(items || []).map((item, index) => [`${itemInvoiceSr(item)}/${itemNoOf(item, index)}`, joinText([itemDescriptionOf(item), item.genericDescription, item.additionalDescription], ' - ')])}
        emptyText="No item in this job"
      />
    </ReportPage>
  );
}

/** iCAFFE "Classification Details (Anti-Dumping)": 19. Anti-dumping notifications of the items. */
export function AntiDumpingReport({ jobData, items }) {
  const rows = (items || []).map((item, index) => ({ item, index, add: parseJsonObject(item.addData && Object.keys(parseJsonObject(item.addData)).length ? item.addData : item.antiDumpingData) }))
    .filter(({ item, add }) => typed(add.notnNo || item.antiDumpingDutyNotification))
    .map(({ item, index, add }) => [
      `${itemInvoiceSr(item)}/${itemNoOf(item, index)}`, String(itemDescriptionOf(item)).slice(0, 80), add.notnNo || item.antiDumpingDutyNotification, add.srNo || item.antiDumpingDutySerialNumber || '',
      add.cth || '', add.qty || '', typed(add.rate) ? `${add.rate}` : '', typed(add.amount) ? formatAmount(add.amount) : '',
    ]);
  return (
    <ReportPage>
      <ReportJobHeader title="19. Anti-Dumping Notifications" jobData={jobData} />
      <Grid headings={['Inv / Item', 'Description', 'Notification No', 'Sr No', 'CTH', 'Qty as per Notn', 'Rate', 'Amount']} rows={rows} emptyText="No item with an anti-dumping notification" />
    </ReportPage>
  );
}

/** iCAFFE "ReImport Details": 20. Shipping Bill details in case of re-import. */
export function ReImportDetailsReport({ jobData, items }) {
  const rows = (items || []).map((item, index) => ({ item, index, re: parseJsonObject(item.reimportData) }))
    .filter(({ re }) => typed(re.shippingBillNo || re.prevBeNo))
    .map(({ item, index, re }) => [
      `${itemInvoiceSr(item)}/${itemNoOf(item, index)}`, re.shippingBillNo || re.prevBeNo, toDmy(re.shippingBillDate || re.prevBeDate), re.portOfExport || re.prevCustomHouseCode || '',
      joinText([re.invoiceNoSb, re.itemNoSb], ' / '), joinText([re.notificationNo, re.notificationSrNo], ' / '),
      typed(re.exportFreight) ? formatAmount(re.exportFreight) : '', typed(re.exportInsurance) ? formatAmount(re.exportInsurance) : '',
      typed(re.customsDuty) ? formatAmount(re.customsDuty) : '', typed(re.exciseDuty) ? formatAmount(re.exciseDuty) : '',
    ]);
  return (
    <ReportPage>
      <ReportJobHeader title="20. Shipping Bill Details in case of Re-import" jobData={jobData} />
      <Grid headings={['Inv / Item', 'S/B No', 'S/B Date', 'Port of Export', 'S/B Inv / Item', 'Notification / Sr', 'Export Freight', 'Export Insurance', 'Customs Duty', 'Excise Duty']} rows={rows} emptyText="No re-imported item in this job" />
    </ReportPage>
  );
}

/** iCAFFE "Job Audit Trail": who made and changed the job, its IGM, invoices and items. */
export function ImportJobAuditTrailReport({ jobData, items }) {
  const job = jobData || {};
  const when = (value) => (value ? new Date(value).toLocaleString('en-IN') : '');
  const by = (row) => row.createdByName || row.createdBy || row.enterBy || '';
  const changedBy = (row) => row.updatedByName || row.updatedBy || row.modifiedBy || '';
  const head = [job.jobNo || '', toDmy(job.jobDate)];
  const block = (title, headings, rows) => (
    <>
      <div className="tw:mt-[8px] tw:mb-[3px] tw:font-bold">{title}</div>
      <Grid headings={headings} rows={rows} emptyText="-" />
    </>
  );
  return (
    <ReportPage>
      <ReportTitle className="tw:mb-[6px]">Job Audit Trail</ReportTitle>
      {block('Job Creation and Modification Detail', ['Job No', 'Job Date', 'Created By', 'Created Date', 'Modified By', 'Modified Date'], [[...head, by(job), when(job.createdAt), changedBy(job), when(job.updatedAt)]])}
      {block('IGM Creation and Modification Detail', ['Job No', 'Job Date', 'IGM No', 'IGM Date', 'Created By', 'Created Date', 'Modified By', 'Modified Date'],
        typed(job.igmNumber || job.igmNo) ? [[...head, job.igmNumber || job.igmNo, toDmy(job.igmDate), by(job), when(job.createdAt), changedBy(job), when(job.updatedAt)]] : [])}
      {block('Invoice Creation and Modification Detail', ['Job No', 'Job Date', 'Inv No', 'Created By', 'Created Date', 'Modified By', 'Modified Date'],
        invoicesOf(job).map((invoice) => [...head, invoiceNoOf(invoice), by(invoice), when(invoice.createdAt), changedBy(invoice), when(invoice.updatedAt)]))}
      {block('Item Creation and Modification Detail', ['Job No', 'Job Date', 'Inv No', 'Item No', 'Created By', 'Created Date', 'Modified By', 'Modified Date'],
        (items || []).map((item, index) => [...head, itemInvoiceSr(item), itemNoOf(item, index), by(item), when(item.createdAt), changedBy(item), when(item.updatedAt)]))}
      {block('Job Submitted Detail', ['Submit By', 'Submit Date', 'Transfer Mode'],
        job.submittedAt || job.icegateSubmittedAt ? [[job.submittedByName || job.submittedBy || '', when(job.submittedAt || job.icegateSubmittedAt), job.transferMode || 'ICEGATE']] : [])}
      <ReportFootnote>From the dates and users the job keeps; a box the job has no record for stays empty.</ReportFootnote>
    </ReportPage>
  );
}

