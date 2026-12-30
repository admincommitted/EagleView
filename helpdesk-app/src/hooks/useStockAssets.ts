import { assetApi } from '@/services/assetApi';
import { useLoadOnFocus } from './useLoadOnFocus';

/** All the assets of the register, loaded again each time the page comes back in sight. */
export const useStockAssets = () => useLoadOnFocus(assetApi.assets);
