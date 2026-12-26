import axiosInstance from '@/services/axiosInstance';

const getData = async (url, params) => (await axiosInstance.get(url, { params })).data;
const postData = async (url, body) => (await axiosInstance.post(url, body)).data;
const putData = async (url, body) => (await axiosInstance.put(url, body)).data;
const deleteData = async (url) => (await axiosInstance.delete(url)).data;

/** /api/consumables: items, stock, slips, reports and the low stock mail. */
export const consumableApi = {
  items: () => getData('/consumables/items'),
  saveItem: (item) => (item.id ? putData(`/consumables/items/${item.id}`, item) : postData('/consumables/items', item)),
  deleteItem: (id) => deleteData(`/consumables/items/${id}`),

  /** { branch } -> one row per item and branch */
  stock: (params) => getData('/consumables/stock', params),
  /** { itemId, branch, from, to } -> { item, opening, rows, closing } */
  ledger: (params) => getData('/consumables/ledger', params),
  /** { type, branch, from, to, search } */
  entries: (params) => getData('/consumables/entries', params),
  /** { by: department | employee | item | branch, branch, from, to } */
  consumption: (params) => getData('/consumables/consumption', params),

  /** kind: stock-in | issue | transfer | adjust */
  saveSlip: (kind, body) => postData(`/consumables/${kind}`, body),
  deleteSlip: (refNo) => deleteData(`/consumables/slips/${encodeURIComponent(refNo)}`),
  receivePoLine: (poItemId, body) => postData(`/consumables/receive-po/${poItemId}`, body),
  moveAssetsToStock: (body) => postData('/consumables/from-assets', body),

  lowStockMail: () => getData('/consumables/low-stock-mail'),
  saveLowStockMail: (body) => putData('/consumables/low-stock-mail', body),
  sendLowStockMailNow: () => postData('/consumables/low-stock-mail/send'),
};

export const RIGHTS_KEY = 'Consumable Stock';

export const TYPE_TEXT = {
  IN: 'Stock In', ISSUE: 'Issue', TRANSFER_OUT: 'Transfer Out', TRANSFER_IN: 'Transfer In', ADJUST_PLUS: 'Count +', ADJUST_MINUS: 'Count -',
};
export const IN_TYPES = ['IN', 'TRANSFER_IN', 'ADJUST_PLUS'];

export const todayIso = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
export const qtyText = (qty) => String(Math.round((Number(qty) || 0) * 1000) / 1000);
