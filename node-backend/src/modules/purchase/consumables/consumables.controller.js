import { ApiResponse } from '../../../core/http/index.js';
import * as consumables from './consumables.service.js';
import * as reports from './consumableReports.service.js';
import * as lowStockMail from './lowStockMail.service.js';

const HTTP_CREATED = 201;

// the login that did it, kept on every entry
const doneByOf = (req) => (req.user && (req.user.fullName || req.user.name || req.user.username)) || '';

export const listItems = async (req, res) => ApiResponse.send(res, await consumables.listItems());
export const createItem = async (req, res) =>
  ApiResponse.send(res, await consumables.saveItem(null, req.body), HTTP_CREATED);
export const updateItem = async (req, res) =>
  ApiResponse.send(res, await consumables.saveItem(req.params.id, req.body));
export const deleteItem = async (req, res) => ApiResponse.send(res, await consumables.deleteItem(req.params.id));

export const stockIn = async (req, res) =>
  ApiResponse.send(res, await consumables.stockIn(req.body, doneByOf(req)), HTTP_CREATED);
export const issueStock = async (req, res) =>
  ApiResponse.send(res, await consumables.issueStock(req.body, doneByOf(req)), HTTP_CREATED);
export const transferStock = async (req, res) =>
  ApiResponse.send(res, await consumables.transferStock(req.body, doneByOf(req)), HTTP_CREATED);
export const adjustStock = async (req, res) =>
  ApiResponse.send(res, await consumables.adjustStock(req.body, doneByOf(req)), HTTP_CREATED);
export const deleteSlip = async (req, res) => ApiResponse.send(res, await consumables.deleteSlip(req.params.refNo));
export const moveAssetsToStock = async (req, res) =>
  ApiResponse.send(res, await consumables.moveAssetsToStock(req.body, doneByOf(req)), HTTP_CREATED);
export const receivePoLine = async (req, res) =>
  ApiResponse.send(res, await consumables.receivePoLine(req.params.itemId, req.body, doneByOf(req)), HTTP_CREATED);

export const stockSummary = async (req, res) => ApiResponse.send(res, await reports.stockSummary(req.query));
export const itemLedger = async (req, res) => ApiResponse.send(res, await reports.itemLedger(req.query));
export const entryRegister = async (req, res) => ApiResponse.send(res, await reports.entryRegister(req.query));
export const consumption = async (req, res) => ApiResponse.send(res, await reports.consumption(req.query));

export const lowStockMailSettings = async (req, res) =>
  ApiResponse.send(res, await lowStockMail.lowStockMailSettings());
export const saveLowStockMailSettings = async (req, res) =>
  ApiResponse.send(res, await lowStockMail.saveLowStockMailSettings(req.body));
export const sendLowStockMailNow = async (req, res) =>
  ApiResponse.send(res, await lowStockMail.sendLowStockMail({ manual: true }));
