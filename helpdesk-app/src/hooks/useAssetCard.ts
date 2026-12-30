import { useCallback } from 'react';
import { assetApi } from '@/services/assetApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { AssetCardData } from '@/types/asset';
import { useLoadOnFocus } from './useLoadOnFocus';
import { useSend } from './useSend';

/** The open repair belongs to the asset in the list already; here it is among all its repairs. */
const withOpenRepair = (card: AssetCardData): AssetCardData => ({
  ...card,
  asset: { ...card.asset, repair: card.repairs.find((repair) => repair.status === 'OPEN') },
});

/** One asset with everything kept about it, and what is taken off it on its own page. */
export function useAssetCard(id: number) {
  const rights = useHelpdeskStore((state) => state.purchase.assets);
  const {
    data: card,
    error,
    isRefreshing,
    refresh,
  } = useLoadOnFocus(useCallback(async () => withOpenRepair(await assetApi.card(id)), [id]));
  const { busyWith, send } = useSend<'removeFile' | 'deleteService'>();

  const change = (kind: 'removeFile' | 'deleteService', work: () => Promise<unknown>, done: string) =>
    send(kind, async () => {
      await work();
      await refresh();
      return done;
    });

  return {
    card,
    error,
    isRefreshing,
    refresh,
    rights,
    busyWith,
    removePhoto: (url: string) => change('removeFile', () => assetApi.removePhoto(id, url), 'Photo removed'),
    removeDocument: (url: string) => change('removeFile', () => assetApi.removeDocument(id, url), 'Document removed'),
    deleteService: (serviceId: number) =>
      change('deleteService', () => assetApi.deleteService(serviceId), 'Service deleted'),
  };
}

export type AssetCardControl = ReturnType<typeof useAssetCard>;
