import axiosInstance from '@/services/axiosInstance';

// an error status carries { error } with the server's message
async function request(config) {
  try {
    return (await axiosInstance.request({ ...config, url: '/field-tracking' + config.url })).data;
  } catch (error) {
    if (!error.response) throw error;
    throw new Error(error.response.data?.error || 'Request failed');
  }
}

export const fieldTrackingApi = {
  agents: () => request({ method: 'get', url: '/agents' }),
  // for a mobile number already in use the server adds nobody and answers that agent
  addAgent: async (agent) => {
    const answer = await request({ method: 'post', url: '/agents', data: agent });
    if (answer.existing) throw new Error(`This mobile number is already used by ${answer.data.name} (${answer.data.id})`);
    return answer;
  },
  updateAgent: ({ id, ...changes }) => request({ method: 'put', url: `/agents/${encodeURIComponent(id)}`, data: changes }),
  deleteAgent: (agentId) => request({ method: 'delete', url: `/agents/${encodeURIComponent(agentId)}` }),
  completeTask: (agentId) => request({ method: 'patch', url: `/agents/${agentId}/task-complete` }),
  disconnectPhone: (agentId) => request({ method: 'post', url: `/agents/${encodeURIComponent(agentId)}/disconnect` }),
  assignTask: (task) => request({ method: 'post', url: '/task', data: task }),
  siren: (alert) => request({ method: 'post', url: '/siren', data: alert }),
  history: (agentId, hours) => request({ method: 'get', url: `/history/${agentId}`, params: hours ? { hours } : undefined }),
  dayReport: (agentId, date) => request({ method: 'get', url: `/report/${encodeURIComponent(agentId)}`, params: { date } }),
  dailyReport: (date) => request({ method: 'get', url: '/report/summary', params: { date } }),
  publicUrl: () => request({ method: 'get', url: '/public-url' }),
  deviceSettings: () => request({ method: 'get', url: '/device/settings' }),
  saveDeviceSettings: (settings) => request({ method: 'put', url: '/device/settings', data: settings }),
};
