import type { Agent, NamedPing, Priority } from '@/types/field';
import axiosInstance from './axiosInstance';

export interface Registration {
  phone: string;
  code: string;
  /** only for a number the office does not have yet */
  name?: string;
  role?: string;
}

/** The calls of /api/field-tracking that a registered phone may make. */
export const fieldApi = {
  register: async (values: Registration) =>
    (await axiosInstance.post<{ token: string; agent: Agent }>('/device/register', values)).data,
  /** answers how many the server has saved */
  sendPings: async (agentId: string, waiting: NamedPing[]) => {
    const pings = waiting.map(({ lat, lng, accuracy, speed, heading, battery, recordedAt, locationName }) => ({
      agentId,
      lat,
      lng,
      accuracy,
      speed,
      heading,
      battery: battery ?? undefined,
      timestamp: recordedAt,
      locationName,
    }));
    return (await axiosInstance.post<{ accepted: number }>('/location/bulk', { pings })).data.accepted;
  },
  setOffline: async (agentId: string) => {
    await axiosInstance.patch(`/agents/${agentId}/status`, { status: 'Offline' });
  },
  /** the words "Self-Assigned" make the server tell the office */
  reportTask: async (agent: Agent, task: string, location: string, priority: Priority) => {
    await axiosInstance.post('/task', {
      agentId: agent.id,
      task,
      location,
      priority,
      assignedBy: `${agent.name} (Self-Assigned)`,
    });
  },
  completeTask: async (agentId: string) => {
    await axiosInstance.patch(`/agents/${agentId}/task-complete`);
  },
};
