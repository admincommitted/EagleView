import { MyAssetsPage } from '@/components/assets/MyAssetsPage';
import { useBottomInset } from '@/hooks/useBottomInset';

export default function MyAssetsScreen() {
  return <MyAssetsPage showBack bottomSpace={useBottomInset() + 12} />;
}
