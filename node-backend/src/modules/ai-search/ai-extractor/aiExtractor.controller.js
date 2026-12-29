import { ApiResponse } from '../../../core/http/index.js';
import { extractInvoice, extractShipment, testExtraction } from './aiExtractor.service.js';
import { readerSettingForScreen, saveReaderSetting, testClaudeKey } from './shipmentReader.settings.js';
import { readJobFor, SERVER_STARTED_AT, startReadJob } from './shipmentReadJobs.js';
import { memoryLine } from '../../../utils/serverHealth.js';

export const extractInvoiceData = async (req, res) => {
  ApiResponse.send(res, await extractInvoice(req.file, req.body));
};

export const extractShipmentData = async (req, res) => {
  ApiResponse.send(res, await extractShipment(req.files, req.body));
};

const userOf = (req) => req.user && req.user.id;

// POST /shipment-read: the same reading as /extract-shipment, started in the background. The answer is the number of
// the job; GET /shipment-read/:jobId says how far it is and, at the end, what was read.
export const startShipmentRead = async (req, res) => {
  const files = req.files || [];
  // the memory before and after every reading goes to the log (utils/serverHealth.js says why)
  console.log(memoryLine(`AI reading of ${files.length} file(s) starts`));
  const job = startReadJob(userOf(req), 'The papers reached the server', (setStep) =>
    extractShipment(files, req.body, setStep).finally(() => console.log(memoryLine('AI reading ended'))),
  );
  res.status(202).json({ success: true, jobId: job.id, serverStartedAt: SERVER_STARTED_AT });
};

export const shipmentReadStatus = async (req, res) => {
  const job = readJobFor(req.params.jobId, userOf(req));
  // the start time goes with the 404 as well: that is how the screen knows the server was restarted in between
  if (!job) {
    return res
      .status(404)
      .json({ success: false, error: 'The server does not have this reading', serverStartedAt: SERVER_STARTED_AT });
  }
  return res.json({ success: true, ...job, serverStartedAt: SERVER_STARTED_AT });
};

export const shipmentReaderRead = async (req, res) => {
  res.json(await readerSettingForScreen());
};

export const shipmentReaderSave = async (req, res) => {
  res.json(await saveReaderSetting(req.body || {}));
};

export const shipmentReaderTest = async (req, res) => {
  res.json(await testClaudeKey());
};

export const testModel = async (req, res) => {
  ApiResponse.send(res, await testExtraction(req.file, req.body));
};
