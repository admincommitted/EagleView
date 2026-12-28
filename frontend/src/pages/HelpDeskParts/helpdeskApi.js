import axiosInstance from '@/services/axiosInstance';

const getData = async (url, params) => (await axiosInstance.get(url, { params })).data;
const postData = async (url, body) => (await axiosInstance.post(url, body)).data;
const putData = async (url, body) => (await axiosInstance.put(url, body)).data;
const deleteData = async (url) => (await axiosInstance.delete(url)).data;

// a ticket or a comment travels as a form, so its photos go along
const asForm = (fields, files) => {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => { if (value != null && value !== '') form.append(key, value); });
  (files || []).forEach((file) => form.append('files', file));
  return form;
};

/** /api/helpdesk: tickets, their record, the categories with their resolvers and the settings. */
export const helpdeskApi = {
  /** who the user is on the Help Desk, the categories and the mail switch */
  me: () => getData('/helpdesk/me'),
  users: () => getData('/helpdesk/users'),
  /** the assets recorded in the user's own name, each with its open tickets */
  myAssets: () => getData('/helpdesk/my-assets'),
  /** { search } -> assets to put on a ticket; without a search the user's own */
  assets: (search) => getData('/helpdesk/assets', { search }),

  /** { scope: mine | desk | all, status, type, branch, categoryId, search, from, to } */
  tickets: (params) => getData('/helpdesk/tickets', params),
  ticket: (id) => getData(`/helpdesk/tickets/${id}`),
  create: (fields, files) => postData('/helpdesk/tickets', asForm(fields, files)),
  comment: (id, text, files) => postData(`/helpdesk/tickets/${id}/comments`, asForm({ text }, files)),
  setStatus: (id, status, note) => postData(`/helpdesk/tickets/${id}/status`, { status, note }),
  /** without a user the asker takes the ticket himself */
  assign: (id, userId) => postData(`/helpdesk/tickets/${id}/assign`, { userId }),
  change: (id, changes) => putData(`/helpdesk/tickets/${id}`, changes),
  /** keeps the purchase order that was just made for this ticket */
  linkPurchase: (id, poId) => postData(`/helpdesk/tickets/${id}/purchase`, { poId }),
  removeFile: (id, fileId) => deleteData(`/helpdesk/tickets/${id}/files/${fileId}`),
  /** the tickets raised on one asset, for the asset card */
  assetTickets: (assetId) => getData(`/helpdesk/assets/${assetId}/tickets`),

  saveCategory: (category) => (category.id ? putData(`/helpdesk/categories/${category.id}`, category) : postData('/helpdesk/categories', category)),
  deleteCategory: (id) => deleteData(`/helpdesk/categories/${id}`),
  saveSettings: (settings) => putData('/helpdesk/settings', settings),
};
