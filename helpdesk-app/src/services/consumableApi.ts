import type { SlipKind } from '@/constants/consumables';
import { SLIPS } from '@/constants/consumables';
import type {
  ConsumableDraft,
  ConsumableEntry,
  ConsumableItem,
  ConsumableStock,
  ConsumableTarget,
  ConsumptionLine,
  ConsumptionQuery,
  EntryQuery,
  Ledger,
  LedgerQuery,
  LowStockMail,
  SlipFields,
} from '@/types/consumable';
import axiosInstance from './axiosInstance';

export interface SlipLine {
  itemId: number;
  qty?: string;
  rate?: string;
  countedQty?: string;
}

/** The same /api/consumables calls as the web's Consumable Stock. */
export const consumableApi = {
  items: async () => (await axiosInstance.get<ConsumableItem[]>('/consumables/items')).data,
  saveItem: async (draft: ConsumableDraft, id?: number) =>
    id
      ? (await axiosInstance.put<ConsumableItem>(`/consumables/items/${id}`, draft)).data
      : (await axiosInstance.post<ConsumableItem>('/consumables/items', draft)).data,
  /** refused when the item was ever in stock */
  deleteItem: async (id: number) => (await axiosInstance.delete<object>(`/consumables/items/${id}`)).data,

  /** a row for each item and branch */
  stock: async (branch: string) =>
    (await axiosInstance.get<ConsumableStock[]>('/consumables/stock', { params: { branch } })).data,
  entries: async (query: EntryQuery) =>
    (await axiosInstance.get<ConsumableEntry[]>('/consumables/entries', { params: query })).data,
  ledger: async (query: LedgerQuery) =>
    (await axiosInstance.get<Ledger>('/consumables/ledger', { params: query })).data,
  consumption: async (query: ConsumptionQuery) =>
    (await axiosInstance.get<ConsumptionLine[]>('/consumables/consumption', { params: query })).data,

  /** no refNo: a count that matches the books changes nothing */
  saveSlip: async (kind: SlipKind, slip: SlipFields & { lines: SlipLine[] }) =>
    (await axiosInstance.post<{ refNo: string | null }>(`/consumables/${SLIPS[kind].path}`, slip)).data,
  deleteSlip: async (refNo: string) =>
    (await axiosInstance.delete<object>(`/consumables/slips/${encodeURIComponent(refNo)}`)).data,

  /** a line of a purchase order goes into stock as a count */
  receivePoLine: async (poItemId: number, body: ConsumableTarget & { branch: string; qty: string }) =>
    (
      await axiosInstance.post<{ refNo: string; item: string; qty: number }>(
        `/consumables/receive-po/${poItemId}`,
        body,
      )
    ).data,
  /** the assets become a count, and their records are removed for good */
  moveAssets: async (body: ConsumableTarget & { ids: number[] }) =>
    (
      await axiosInstance.post<{ refNo: string; item: string; unit: string; qty: number; removed: number }>(
        '/consumables/from-assets',
        body,
      )
    ).data,

  lowStockMail: async () => (await axiosInstance.get<LowStockMail>('/consumables/low-stock-mail')).data,
  saveLowStockMail: async (settings: LowStockMail) =>
    (await axiosInstance.put<LowStockMail>('/consumables/low-stock-mail', settings)).data,
  sendLowStockMail: async () =>
    (await axiosInstance.post<{ sent: number; to: string }>('/consumables/low-stock-mail/send')).data,
};
