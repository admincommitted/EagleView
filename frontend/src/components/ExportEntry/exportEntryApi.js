import axiosInstance from '@/services/axiosInstance';

const getData = async (url, config) => (await axiosInstance.get(url, config)).data;
const postData = async (url, body, config) => (await axiosInstance.post(url, body, config)).data;
const putData = async (url, body, config) => (await axiosInstance.put(url, body, config)).data;
const deleteData = async (url, config) => (await axiosInstance.delete(url, config)).data;

export const exportEntryApi = {
  // append new calls at the end; several screens add to this object
  itemIcegateProfiles: () => getData('/icegate-profiles'),
  // tariff lines by RITC or description, searched on the server (the tariff is too long to load whole).
  // withOldCodes: also the codes marked old in the Tariff master (they have left the customs tariff) - only for
  // looking up the code an item already carries, never for the search window
  itemTariffSearch: (query, limit, withOldCodes) =>
    getData('/masters/tariffheaders/all', { params: { q: query, limit, all: withOldCodes ? 1 : undefined } }),
  itemDrawbacks: () => getData('/masters/drawbacks'),
  itemRodteps: () => getData('/masters/rodteps'),
  itemExportPolicies: () => getData('/masters/exportpolicies'),
  itemEsanchitMasters: () => getData('/masters/esanchits'),
  importJobsByBe: (beNo, beDate) => getData('/import-jobs/by-be', { params: { beNo, ...(beDate && { beDate }) } }),
  keepEsanchitPdf: (formData) => postData('/icegate/esanchit-archive', formData),
  uploadEsanchitPdf: (formData) => postData('/icegate/upload-esanchit', formData),
  exportJobList: (limit) => getData('/export-jobs', { params: { limit } }),
  exportJobById: (id) => getData(`/export-jobs/${id}`),
  // who has a job open right now: said by the screen that has it, asked for the warning and for the job list
  jobOpenHere: (jobId, screen) => postData(`/job-presence/export/${jobId}`, { screen }),
  jobClosedHere: (jobId, screen) => deleteData(`/job-presence/export/${jobId}`, { params: { screen } }),
  jobsOpenElsewhere: (screen) => getData('/job-presence/export', { params: { screen } }),
  queryJobs: (params) => getData('/export-jobs', { params }),
  queryJobLogs: (id) => getData(`/export-jobs/${id}/logs`),
  queryEsanchitArchive: (jobNo) => getData('/icegate/esanchit-archive', { params: { jobNo } }),
  // read even with an error status: ICEGATE's own message is in the answer
  querySbAck: (jobId) => postData('/icegate/sb-ack', { jobId }, { validateStatus: (status) => status !== 401 }),
  queryAddTimelineEntry: (entry) => postData('/timeline', entry),
  queryBulkZip: (files, zipName) => postData('/bulk-zip', { files, zipName }, { responseType: 'blob' }),
  headerChaMaster: () => getData('/masters/cha-master'),
  headerAirports: () => getData('/locations/airports'),
  headerVessels: () => getData('/masters/vessels'),
  headerWarehouses: () => getData('/masters/warehouses'),
  headerCities: (query) => getData('/locations/cities', { params: { q: query, limit: 50 } }),
  reportFavourites: () => getData('/user-prefs/export_report_favs'),
  saveReportFavourites: (ids) => putData('/user-prefs/export_report_favs', { value: ids }),
  reportSendMail: (mail) => postData('/email/send', mail),
  // the settings every user may read: the name of the software for the head of the checklist
  reportAppSettings: () => getData('/settings'),
  nextJobNo: (params) => getData('/export-jobs/next-sequence', { params }),
  saveJob: (job) => postData('/export-jobs', job),
  deleteJob: (id, force) => deleteData(`/export-jobs/${id}`, force ? { params: { force: 1 } } : undefined),
  previewSb: (sbRequest) => postData('/icegate/preview-sb', sbRequest),
  flatSbFile: (sbRequest) => postData('/icegate/flat-sb', sbRequest),
  signSbFile: (sbRequest) => postData('/icegate/sign-sb-file', sbRequest),
  sbToSign: (sbRequest) => postData('/icegate/sb-to-sign', sbRequest),
  submitSb: (sbRequest) => postData('/icegate/submit-sb', sbRequest),
  extractInvoicePdf: (formData) => postData('/ai-extractor/extract-invoice', formData),
  dashboardLiveTracking: (params) => getData('/export-dashboard/live-tracking', { params }),
  sendWhatsapp: (message) => postData('/notifications/whatsapp', message),
  // the licence lines of an exporter on its earlier jobs (Scheme > License, F7 on Reg No)
  licenceHistory: (params) => getData('/export-jobs/licence-history', { params }),
  // the documents with an IRN that the Export jobs already hold (e-Sanchit window, F7 on IRN / Doc. Ref. No.)
  esanchitDocuments: () => getData('/export-jobs/esanchit-documents'),
  // today in India and the last day of RoDTEP (Settings > Validity Alerts), for the RoDTEP row of SW Info
  schemeDays: () => getData('/export-jobs/scheme-days'),
  // the exporter's other jobs of this financial year with the same invoice no (iCAFFE warns about them)
  invoiceNoCheck: (params) => getData('/export-jobs/invoice-no-check', { params }),
  // Masters > Item Template (jobType SB = Shipping Bill)
  itemTemplates: () => getData('/masters/itemtemplates'),
  addItemTemplate: (template) => postData('/masters/itemtemplates', template),
  updateItemTemplate: (id, template) => putData(`/masters/itemtemplates/${id}`, template),
  // the papers of one shipment (PDFs, the text of Excel sheets, the text of the mail) read together by AI
  extractShipment: (formData) => postData('/ai-extractor/extract-shipment', formData),
  // the same reading as a job: start it, then ask how far it is (utils/shipmentReadJob.js)
  startShipmentRead: (formData) => postData('/ai-extractor/shipment-read', formData),
  shipmentReadStatus: (jobId) => getData(`/ai-extractor/shipment-read/${jobId}`),
  // the office mailbox, read only: the mails that carry invoice / packing list files, and one mail with its files
  mailboxes: () => getData('/export-mail/mailboxes'),
  // fresh: ask the mailbox itself (Refresh); otherwise the server may answer with the list it read a moment ago
  mailList: (mailboxId, days, fresh = false) => getData('/export-mail/list', { params: { mailboxId, days, ...(fresh ? { fresh: 1 } : {}) } }),
  // `others`: more mails of the same conversation, read together with this one; `replies`: its replies without
  // papers, of which only the writer's own words are taken
  mailRead: (mailboxId, uid, others = [], replies = []) => getData('/export-mail/read', { params: { mailboxId, uid, others: others.join(','), replies: replies.join(',') } }),
};

export { getData, postData, putData, deleteData };
