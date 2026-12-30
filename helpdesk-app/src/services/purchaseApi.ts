import type {
  PastItem,
  PoDecisionDraft,
  PoFields,
  PoPage,
  PoQuery,
  PurchaseOrder,
  Vendor,
  VendorDraft,
} from '@/types/purchase';
import type { PickedFile } from '@/types/helpdesk';
import axiosInstance from './axiosInstance';
import { fileForm, LONG_TIMEOUT_MS } from './fileForm';

// saving, deciding and sending again answer only after the server has sent its mails
const slow = { timeout: LONG_TIMEOUT_MS };

/** The same /api/po calls as the web's Purchase Management and Vendor Master. */
export const purchaseApi = {
  orders: async (query: PoQuery) => (await axiosInstance.get<PoPage>('/po', { params: query })).data,
  order: async (id: number) => (await axiosInstance.get<PurchaseOrder>(`/po/${id}`)).data,
  createOrder: async (fields: PoFields, quotation: PickedFile[]) =>
    (await axiosInstance.post<{ poId: number; poNumber: string }>('/po', fileForm(fields, quotation, 'quote'), slow))
      .data,
  /** without a new quotation the PO keeps the old one */
  changeOrder: async (id: number, fields: PoFields, quotation: PickedFile[]) =>
    (await axiosInstance.put<{ message: string }>(`/po/${id}`, fileForm(fields, quotation, 'quote'), slow)).data,
  decide: async (id: number, decision: PoDecisionDraft) =>
    (await axiosInstance.put<{ status: string }>(`/po/${id}/action`, decision, slow)).data,
  resend: async (id: number) =>
    (await axiosInstance.post<{ message: string }>(`/po/${id}/resend`, undefined, slow)).data,
  /** where the approval request of a PO goes */
  approvalContact: async (poId: number) =>
    (await axiosInstance.get<{ email: string; phone: string }>('/po/approval-contact', { params: { poId } })).data,
  deleteOrder: async (id: number) => (await axiosInstance.delete<{ message: string }>(`/po/${id}`)).data,
  pastItems: async (name: string) =>
    (await axiosInstance.get<PastItem[]>('/po/item-history/search', { params: { q: name } })).data,

  vendors: async () => {
    const { data } = await axiosInstance.get<Vendor[]>('/po/vendors');
    return data.sort((one, other) => (one.vendorName ?? '').localeCompare(other.vendorName ?? ''));
  },
  saveVendor: async (vendor: VendorDraft, id?: number) =>
    id
      ? (await axiosInstance.put<Vendor>(`/po/vendors/${id}`, vendor)).data
      : (await axiosInstance.post<Vendor>('/po/vendors', vendor)).data,
  /** refused while a purchase order uses the vendor */
  deleteVendor: async (id: number) => (await axiosInstance.delete<{ success: boolean }>(`/po/vendors/${id}`)).data,
};
