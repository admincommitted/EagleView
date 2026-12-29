import { CheckCircle, FileDown, Upload } from 'lucide-react';
import { Button, FileButton, Modal } from '@/components/ui';

// iCAFFE's Item Excel on the Items tab: "Download Sample" and "Download Sample DBK" give its two item files,
// "Validate Excel" says what is wrong with the lines of a file without taking any, and "Read Excel" takes the lines
// that pass. A line that fails is listed with its row in the sheet and what is wrong.
function ItemExcel({ ctx }) {
  const { closeItemExcel, excelResult, downloadItemSample, validateItemExcel, readItemExcel, exportData } = ctx;
  const invoiceCount = (exportData?.invoices || []).length;
  const more = (count, shown) => (count > shown ? <li>... and {count - shown} more</li> : null);
  return (
    <Modal
      open title="Read Item Excel" width={760} closeOnOutside={false} onClose={closeItemExcel}
      description={`Every line of the sheet is an item; "Inv Serial No" says which of the ${invoiceCount} invoice(s) of the job it goes under. A line is checked as an item typed in the form.`}
      footer={<Button onClick={closeItemExcel}>Close</Button>}
    >
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <Button onClick={() => downloadItemSample('items')}><FileDown /> Download Sample</Button>
        <Button onClick={() => downloadItemSample('items-dbk')} title="The item file with IGST_RATE and IDENTIFIERS_INFO_CODE"><FileDown /> Download Sample DBK</Button>
        <span className="tw:h-[22px] tw:w-px tw:bg-border" />
        <FileButton accept=".xlsx,.xls,.csv" onFiles={validateItemExcel} title="Check the lines of a file; nothing is added"><CheckCircle /> Validate Excel</FileButton>
        <FileButton variant="success" accept=".xlsx,.xls,.csv" onFiles={readItemExcel} title="Add the lines that pass as items"><Upload /> Read Excel</FileButton>
      </div>
      {excelResult && (
        <div className="tw:rounded-sm tw:border tw:border-border tw:px-2 tw:py-1.5 tw:text-[12px]">
          <div className="tw:font-semibold">
            {excelResult.file}: {excelResult.total} line(s).{' '}
            {excelResult.kind === 'read'
              ? `${excelResult.taken} item(s) added${excelResult.refusedCount ? `, ${excelResult.refusedCount} not taken` : ''}.`
              : `${excelResult.okCount} can be read${excelResult.refusedCount ? `, ${excelResult.refusedCount} cannot` : ' - nothing wrong found'}. Nothing was added.`}
          </div>
          {excelResult.refusedCount > 0 && (
            <ul role="alert" className="tw:m-0 tw:mt-1 tw:max-h-[220px] tw:list-none tw:overflow-y-auto tw:p-0 tw:text-destructive">
              {excelResult.refused.map((line) => <li key={line}>{line}</li>)}
              {more(excelResult.refusedCount, excelResult.refused.length)}
            </ul>
          )}
          {excelResult.notes.length > 0 && (
            <ul className="tw:m-0 tw:mt-1 tw:max-h-[120px] tw:list-none tw:overflow-y-auto tw:p-0 tw:text-muted-foreground">
              {excelResult.notes.map((line) => <li key={line}>{line}</li>)}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}

// mounted only while it is open
export default function ItemExcelWindow({ ctx }) {
  return ctx.isItemExcelOpen ? <ItemExcel ctx={ctx} /> : null;
}
