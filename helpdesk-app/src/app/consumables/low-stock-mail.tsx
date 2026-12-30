import { FormLoading } from '@/components/common/FormLoading';
import { LowStockMailForm } from '@/components/consumables/LowStockMailForm';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { consumableApi } from '@/services/consumableApi';

export default function LowStockMailScreen() {
  const { data: settings, error, refresh } = useLoadOnFocus(consumableApi.lowStockMail);
  if (!settings) return <FormLoading title="Low Stock Mail" error={error} onRetry={refresh} />;
  return <LowStockMailForm settings={settings} />;
}
