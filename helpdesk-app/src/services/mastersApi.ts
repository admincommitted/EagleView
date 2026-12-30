import type { Department } from '@/types/purchase';
import axiosInstance from './axiosInstance';

interface BranchRow {
  branchName: string | null;
  status?: string | null;
}

export const mastersApi = {
  /** the names of the active company branches, each once */
  branchNames: async () => {
    const { data } = await axiosInstance.get<BranchRow[] | { data?: BranchRow[]; rows?: BranchRow[] }>(
      '/masters/company-branches',
    );
    const rows = Array.isArray(data) ? data : (data.data ?? data.rows ?? []);
    const names = rows
      .filter((row) => row.status !== 'Inactive')
      .map((row) => (row.branchName ?? '').trim())
      .filter(Boolean);
    return names.filter((name, index) => names.findIndex((one) => one.toUpperCase() === name.toUpperCase()) === index);
  },
  /** the active departments */
  departments: async () => (await axiosInstance.get<Department[]>('/masters/departments')).data,
};
