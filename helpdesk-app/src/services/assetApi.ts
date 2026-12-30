import type {
  Asset,
  AssetCardData,
  AssetCategory,
  AssetCategoryDraft,
  AssetDraft,
  ContractFields,
  ContractLine,
  Employee,
  HistoryLine,
  HistoryQuery,
  MatchedNames,
  Renewal,
  RepairLine,
  RepairQuery,
} from '@/types/asset';
import type { PickedFile } from '@/types/helpdesk';
import type { PurchaseOrder } from '@/types/purchase';
import axiosInstance from './axiosInstance';
import { fileForm, LONG_TIMEOUT_MS } from './fileForm';

const slow = { timeout: LONG_TIMEOUT_MS };

interface Updated {
  updated: number;
}

/** The same /api/assets calls as the web's Asset & Stock Management. */
export const assetApi = {
  assets: async () => (await axiosInstance.get<Asset[]>('/assets')).data,
  card: async (id: number) => (await axiosInstance.get<AssetCardData>(`/assets/${id}/card`)).data,
  saveAsset: async (draft: AssetDraft, id?: number) =>
    id
      ? (await axiosInstance.put<Asset>(`/assets/register/${id}`, draft)).data
      : (await axiosInstance.post<Asset>('/assets/register', draft)).data,

  /** the approved purchase orders; the server sends all of them only without a page */
  approvedOrders: async () => {
    const { data } = await axiosInstance.get<PurchaseOrder[]>('/po');
    return data.filter((order) => order.status === 'Approved');
  },
  /** every unit of the PO line that is still to come becomes an asset of its own */
  receive: async (itemId: number) =>
    (await axiosInstance.post<{ created: number; units: number }>(`/assets/receive/${itemId}`)).data,

  employees: async () => (await axiosInstance.get<Employee[]>('/assets/employees')).data,
  /** puts the user on the assets that carry only a typed name */
  matchNames: async () => (await axiosInstance.post<MatchedNames>('/assets/link-holders')).data,
  assign: async (body: {
    ids: number[];
    assignedUserId: number | null;
    department: string;
    branch: string;
    date: string;
    remarks: string;
  }) => (await axiosInstance.post<Updated>('/assets/assign', body)).data,
  takeBack: async (body: { ids: number[]; date: string; remarks: string }) =>
    (await axiosInstance.post<Updated>('/assets/return', body)).data,
  moveToBranch: async (body: { ids: number[]; branch: string; date: string; remarks: string }) =>
    (await axiosInstance.post<Updated>('/assets/move-branch', body)).data,

  repairs: async (query: RepairQuery) =>
    (await axiosInstance.get<RepairLine[]>('/assets/repairs', { params: query })).data,
  sendForRepair: async (body: {
    ids: number[];
    vendorName: string;
    problem: string;
    date: string;
    expectedDate: string;
    remarks: string;
  }) => (await axiosInstance.post<Updated>('/assets/repairs', body)).data,
  closeRepair: async (repairId: number, body: { date: string; cost: string; remarks: string }) =>
    (await axiosInstance.post<{ id: number }>(`/assets/repairs/${repairId}/close`, body)).data,

  discard: async (id: number, reason: string, photo: PickedFile[]) =>
    (await axiosInstance.post<Asset>(`/assets/${id}/discard`, fileForm({ reason }, photo, 'photo'), slow)).data,
  /** the same bill goes on all the assets */
  addBill: async ([firstId, ...otherIds]: number[], warrantyExpiryDate: string, bill: PickedFile[]) =>
    (
      await axiosInstance.post<Updated>(
        `/assets/${firstId}/bill`,
        fileForm({ assetIds: otherIds.join(','), warrantyExpiryDate }, bill, 'bill'),
        slow,
      )
    ).data,
  addPhotos: async (id: number, photos: PickedFile[]) =>
    (await axiosInstance.post<{ photos: string[] }>(`/assets/${id}/photos`, fileForm({}, photos, 'photos'), slow)).data,
  removePhoto: async (id: number, url: string) =>
    (await axiosInstance.post<{ photos: string[] }>(`/assets/${id}/photos/remove`, { url })).data,
  addDocument: async (id: number, name: string, document: PickedFile[]) =>
    (await axiosInstance.post<object>(`/assets/${id}/documents`, fileForm({ name }, document, 'document'), slow)).data,
  removeDocument: async (id: number, url: string) =>
    (await axiosInstance.post<object>(`/assets/${id}/documents/remove`, { url })).data,
  addService: async (
    id: number,
    line: {
      serviceType: string;
      serviceDate: string;
      vendorName: string;
      cost: string;
      reading: string;
      nextDueDate: string;
      remarks: string;
    },
  ) => (await axiosInstance.post<object>(`/assets/${id}/services`, line)).data,
  deleteService: async (serviceId: number) =>
    (await axiosInstance.delete<object>(`/assets/services/${serviceId}`)).data,

  contracts: async (query: { status: string; type: string }) =>
    (await axiosInstance.get<ContractLine[]>('/assets/contracts', { params: query })).data,
  /** without a new document the contract keeps the old one */
  saveContract: async (
    fields: ContractFields,
    isActive: boolean,
    assetIds: number[],
    document: PickedFile[],
    id?: number,
  ) => {
    // as text: a form leaves out what is empty, and "not active" must reach the server
    const form = fileForm(
      { ...fields, isActive: String(isActive), assetIds: assetIds.join(',') },
      document,
      'document',
    );
    return id
      ? (await axiosInstance.put<object>(`/assets/contracts/${id}`, form, slow)).data
      : (await axiosInstance.post<object>('/assets/contracts', form, slow)).data;
  },
  deleteContract: async (id: number) => (await axiosInstance.delete<object>(`/assets/contracts/${id}`)).data,

  renewals: async (days: string) =>
    (await axiosInstance.get<Renewal[]>('/assets/expiries', { params: { days, branch: 'ALL' } })).data,
  history: async (query: HistoryQuery) =>
    (await axiosInstance.get<HistoryLine[]>('/assets/history', { params: query })).data,

  categories: async () => (await axiosInstance.get<AssetCategory[]>('/assets/categories')).data,
  saveCategory: async (category: AssetCategoryDraft) =>
    category.id
      ? (await axiosInstance.put<AssetCategory>(`/assets/categories/${category.id}`, category)).data
      : (await axiosInstance.post<AssetCategory>('/assets/categories', category)).data,
  /** refused while an asset uses the category */
  deleteCategory: async (id: number) => (await axiosInstance.delete<object>(`/assets/categories/${id}`)).data,
};
