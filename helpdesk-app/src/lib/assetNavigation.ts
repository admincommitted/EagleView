import { router } from 'expo-router';
import type { AssetActionKind } from '@/constants/assetActions';

export const openAsset = (id: number) => router.push({ pathname: '/stock/[id]', params: { id } });

export const openAssetAction = (kind: AssetActionKind, ids: number[]) =>
  router.push({ pathname: '/stock/action', params: { kind, ids: ids.join(',') } });

export const openMoveToConsumables = (ids: number[]) =>
  router.push({ pathname: '/consumables/move', params: { ids: ids.join(',') } });
