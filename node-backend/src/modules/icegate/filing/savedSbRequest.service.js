// The Shipping Bill request (exportData, items, invoices) made from the SAVED export job, exactly as the export
// screen makes it when it opens the job - so that what is filed is the job in EagleView, not whatever a browser sent.
//
// Server copy of the screen's own steps; keep the two the same:
//   frontend/src/components/ExportEntry/ExportEntryLayoutParts/exportJobListActions.js  (openJob, itemsOfJob)
//   frontend/src/components/ExportEntry/ExportEntryLayoutParts/exportContainers.js      (toHeaderContainers)
//   frontend/src/components/ExportEntry/ExportEntryLayoutParts/sbRequest.js             (sbRequestOf)
//   frontend/src/utils/asList.js                                                        (withItemLists)
import { NotFoundError } from '../../../core/http/index.js';
import { loadExportJob } from '../../customs/export-job/exportJob.service.js';

// the list fields of an export item; one saved as JSON text ('[]', '[{...}]') is a list again
const ITEM_LISTS = [
  'swInfos',
  'swStatements',
  'reExports',
  'eSanchitList',
  'supportDocs',
  'cessRows',
  'constRows',
  'prodRows',
  'ctrlRows',
];

function asList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(value.trim());
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function withItemLists(item) {
  if (!item || typeof item !== 'object') return item;
  const withLists = { ...item };
  for (const listName of ITEM_LISTS) {
    const value = withLists[listName];
    if (value !== undefined && value !== null && !Array.isArray(value)) withLists[listName] = asList(value);
  }
  return withLists;
}

const hasContainerNo = (row) => row && (row.containerNo || row.ContainerNumber);

// the saved container rows in the shape of SB Header > Container Details (the list that is filed)
const toHeaderContainers = (rows) =>
  (Array.isArray(rows) ? rows : []).filter(hasContainerNo).map((row) => ({
    ContainerNumber: row.ContainerNumber || row.containerNo || '',
    ContainerSize: row.ContainerSize || row.size || '',
    ContainerType: row.ContainerType || row.type || '',
    ExciseSealNo: row.ExciseSealNo || row.exciseSealNo || row.sealNo || '',
    SealDate: row.SealDate || row.sealDate || '',
    SealTypeIndicator: row.SealTypeIndicator || row.sealType || '',
    SealDeviceID: row.SealDeviceID || row.deviceId || '',
    NoOfPktsStuffed: row.NoOfPktsStuffed || row.stuffedPkgs || '',
    VGM: row.VGM || row.vgmWeight || '',
    MovementDocumentType: row.MovementDocumentType || row.docType || '',
    MovementDocumentNumber: row.MovementDocumentNumber || row.docNo || '',
    EqmntType: row.EqmntType || row.eqmntType || '',
    EqmntQty: row.EqmntQty || row.eqmntQty || '',
    EqmntQtyCode: row.EqmntQtyCode || row.eqmntQtyCode || '',
  }));

// items of ALL invoices, each with its invoice serial
const itemsOfJob = (job) =>
  (job.invoices || []).flatMap((invoice, index) =>
    (invoice.items || []).map((item) => withItemLists({ ...item, invSr: item.invSr || index + 1 })),
  );

/** { exportData, items, invoices } of a saved export job, as the screen would send them; 404 when the job is gone. */
export async function savedSbRequest(jobId) {
  const job = await loadExportJob(jobId);
  if (!job) throw new NotFoundError('Job not found', { body: { success: false, error: 'Job not found' } });
  // jobs saved before the header list was kept only have the containers rows
  if (!(Array.isArray(job.Containers) && job.Containers.length) && (job.containers || []).length) {
    job.Containers = toHeaderContainers(job.containers);
    job.containerFlag = 'Y';
  }
  return {
    exportData: { ...job, dbkItems: job.dbkItems || [], licenseItems: job.licenseItems || [] },
    items: itemsOfJob(job),
    invoices: job.invoices || [],
  };
}
