import { MyAssetsPage } from '@/components/assets/MyAssetsPage';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';

export default function MyAssetsTab() {
  return <MyAssetsPage bottomSpace={useTabBarSpace()} />;
}
