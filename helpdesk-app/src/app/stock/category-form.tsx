import { useLocalSearchParams } from 'expo-router';
import { Tags } from 'lucide-react-native';
import { EmptyPage } from '@/components/common/EmptyPage';
import { FormLoading } from '@/components/common/FormLoading';
import { AssetCategoryForm } from '@/components/stock/AssetCategoryForm';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { assetApi } from '@/services/assetApi';

/** A new kind of asset, or with ?id= the one to edit. */
export default function AssetCategoryFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <EditCategory id={Number(id)} /> : <AssetCategoryForm />;
}

function EditCategory({ id }: { id: number }) {
  const { data: categories, error, refresh } = useLoadOnFocus(assetApi.categories);
  const category = categories?.find((one) => one.id === id);
  if (!categories) return <FormLoading title="Edit Asset Category" error={error} onRetry={refresh} />;
  if (!category) return <EmptyPage title="Asset Category" icon={Tags} text="It was not found." showBack />;
  return <AssetCategoryForm category={category} />;
}
