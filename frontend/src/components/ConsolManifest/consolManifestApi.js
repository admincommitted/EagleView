// Air consol manifest (CGM): calls to /consol-manifest.
import axiosInstance from '@/services/axiosInstance';

// resolves the server's answer; throws an Error with the server's message (and its answer on .data, e.g. the checks
// that stopped a file) on an error status or { success: false }
async function api(path, { method = 'GET', body, params } = {}) {
  let response;
  try {
    response = await axiosInstance.request({ url: '/consol-manifest' + path, method, data: body, params });
  } catch (error) {
    if (!error.response) throw error;
    const answer = error.response.data || {};
    throw Object.assign(new Error(answer.error || answer.message || 'Server answered ' + error.response.status), { data: answer });
  }
  const answer = response.data;
  if (answer?.success === false) throw Object.assign(new Error(answer.error || 'Server answered ' + response.status), { data: answer });
  return answer;
}

export const consolManifestApi = {
  list: (filters) => api('/', { params: filters }),
  defaults: () => api('/defaults'),
  get: (id) => api('/' + id),
  create: (manifest) => api('/', { method: 'POST', body: manifest }),
  update: (id, manifest) => api('/' + id, { method: 'PUT', body: manifest }),
  remove: (id) => api('/' + id, { method: 'DELETE' }),
  housesFromDockets: (mawbNo) => api('/houses-from-dockets', { params: { mawbNo } }),
  check: (manifest) => api('/check', { method: 'POST', body: manifest }),
  // kind: F fresh, S supplementary, A amendment, D delete
  makeFile: (id, options) => api(`/${id}/file`, { method: 'POST', body: options }),
  filingFile: (filingId) => api(`/filings/${filingId}/download`),
  // writes the IGM number of the manifest onto the dockets of its lines; overwrite replaces another IGM number there
  igmToDockets: (id, overwrite = false) => api(`/${id}/igm-to-dockets`, { method: 'POST', body: { overwrite } }),
  readReply: (filingId, fileName, content) => api(`/filings/${filingId}/reply`, { method: 'POST', body: { fileName, content } }),
};
