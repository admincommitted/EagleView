import type {
  Category,
  CategoryDraft,
  DeskAsset,
  DeskMe,
  DeskSettings,
  DeskUser,
  MyAsset,
  PickedFile,
  Ticket,
  TicketChanges,
  TicketDetail,
  TicketDraft,
  TicketQuery,
} from '@/types/helpdesk';
import type { TicketStatus } from '@/constants/tickets';
import axiosInstance from './axiosInstance';
import { fileForm, LONG_TIMEOUT_MS } from './fileForm';

/** The same /api/helpdesk calls as the web Help Desk. */
export const helpdeskApi = {
  me: async () => (await axiosInstance.get<DeskMe>('/helpdesk/me')).data,
  /** without a search: the assets in the user's own name */
  assets: async (search: string) =>
    (await axiosInstance.get<DeskAsset[]>('/helpdesk/assets', { params: { search } })).data,
  /** the tickets raised about one asset */
  assetTickets: async (assetId: number) =>
    (await axiosInstance.get<Ticket[]>(`/helpdesk/assets/${assetId}/tickets`)).data,
  myAssets: async () => (await axiosInstance.get<MyAsset[]>('/helpdesk/my-assets')).data,
  createTicket: async (draft: TicketDraft, files: PickedFile[]) =>
    (
      await axiosInstance.post<TicketDetail>('/helpdesk/tickets', fileForm(draft, files, 'files'), {
        timeout: LONG_TIMEOUT_MS,
      })
    ).data,
  tickets: async (query: TicketQuery) =>
    (await axiosInstance.get<Ticket[]>('/helpdesk/tickets', { params: query })).data,
  ticket: async (id: number) => (await axiosInstance.get<TicketDetail>(`/helpdesk/tickets/${id}`)).data,
  comment: async (id: number, text: string, files: PickedFile[]) =>
    (
      await axiosInstance.post<TicketDetail>(`/helpdesk/tickets/${id}/comments`, fileForm({ text }, files, 'files'), {
        timeout: LONG_TIMEOUT_MS,
      })
    ).data,
  setStatus: async (id: number, status: TicketStatus, note: string) =>
    (await axiosInstance.post<TicketDetail>(`/helpdesk/tickets/${id}/status`, { status, note })).data,
  /** without a user the asker takes the ticket */
  assign: async (id: number, userId?: number) =>
    (await axiosInstance.post<TicketDetail>(`/helpdesk/tickets/${id}/assign`, { userId })).data,
  changeTicket: async (id: number, changes: TicketChanges) =>
    (await axiosInstance.put<TicketDetail>(`/helpdesk/tickets/${id}`, changes)).data,
  removeFile: async (id: number, fileId: number) =>
    (await axiosInstance.delete<TicketDetail>(`/helpdesk/tickets/${id}/files/${fileId}`)).data,
  users: async () => (await axiosInstance.get<DeskUser[]>('/helpdesk/users')).data,
  saveCategory: async ({ id, ...values }: CategoryDraft) =>
    id
      ? (await axiosInstance.put<Category>(`/helpdesk/categories/${id}`, values)).data
      : (await axiosInstance.post<Category>('/helpdesk/categories', values)).data,
  /** a category that has tickets is only switched off */
  deleteCategory: async (id: number) =>
    (await axiosInstance.delete<{ id: number; switchedOff?: boolean }>(`/helpdesk/categories/${id}`)).data,
  /** saves only what is sent and answers all the settings */
  saveSettings: async (changes: Partial<DeskSettings>) =>
    (await axiosInstance.put<DeskSettings>('/helpdesk/settings', changes)).data,
};
