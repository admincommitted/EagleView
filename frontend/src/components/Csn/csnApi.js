// SCMTR CSN (Cargo Summary Notification): calls to /csn.
import axiosInstance from '@/services/axiosInstance';

// resolves the server's answer; throws an Error with the server's message (and its answer on .data, e.g. the checks
// that stopped a file) on an error status or { success: false }
async function api(path, { method = 'GET', body, params } = {}) {
  let response;
  try {
    response = await axiosInstance.request({ url: '/csn' + path, method, data: body, params });
  } catch (error) {
    if (!error.response) throw error;
    const answer = error.response.data || {};
    throw Object.assign(new Error(answer.error || answer.message || 'Server answered ' + error.response.status), { data: answer });
  }
  const answer = response.data;
  if (answer?.success === false) throw Object.assign(new Error(answer.error || 'Server answered ' + response.status), { data: answer });
  return answer;
}

export const csnApi = {
  list: (filters) => api('/', { params: filters }),
  defaults: () => api('/defaults'),
  get: (id) => api('/' + id),
  create: (job) => api('/', { method: 'POST', body: job }),
  update: (id, job) => api('/' + id, { method: 'PUT', body: job }),
  remove: (id) => api('/' + id, { method: 'DELETE' }),
  // the house BLs of a master BL from the Import Sea / Export Sea dockets
  blsFromDockets: (mblNo, direction) => api('/bls-from-dockets', { params: { mblNo, direction } }),
  check: (job) => api('/check', { method: 'POST', body: job }),
  // kind: F fresh, A amendment
  makeFile: (id, kind) => api(`/${id}/file`, { method: 'POST', body: { kind } }),
  filingFile: (filingId) => api(`/filings/${filingId}/download`),
  readReply: (filingId, fileName, content) => api(`/filings/${filingId}/reply`, { method: 'POST', body: { fileName, content } }),
  // straight to ICEGATE: the file signed with the DSC token (only to look at, or sent), and its answer asked back
  signFiling: (filingId, pin) => api(`/filings/${filingId}/sign`, { method: 'POST', body: { pin } }),
  sendFiling: (filingId, pin) => api(`/filings/${filingId}/send`, { method: 'POST', body: { pin } }),
  fetchReply: (filingId) => api(`/filings/${filingId}/fetch-reply`, { method: 'POST' }),
  // customs took the file, told another way: the CSN number is typed in
  markAccepted: (id, csnNo, csnDate) => api(`/${id}/accepted`, { method: 'POST', body: { csnNo, csnDate } }),
};
