import { ApiResponse } from '../../../core/http/index.js';
import { extractInvoice, extractShipment, testExtraction } from './aiExtractor.service.js';
import { readerSettingForScreen, saveReaderSetting, testClaudeKey } from './shipmentReader.settings.js';

export const extractInvoiceData = async (req, res) => {
  ApiResponse.send(res, await extractInvoice(req.file, req.body));
};

export const extractShipmentData = async (req, res) => {
  ApiResponse.send(res, await extractShipment(req.files, req.body));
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
