import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { PackageX } from 'lucide-react-native';
import { View } from 'react-native';
import { EmptyPage } from '@/components/common/EmptyPage';
import { FormSkeleton } from '@/components/common/FormSkeleton';
import { LoadError } from '@/components/common/LoadError';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { AssetActionForm } from '@/components/stock/AssetActionForm';
import { ASSET_ACTIONS, type AssetActionKind } from '@/constants/assetActions';
import { useBranchNames } from '@/hooks/useBranchNames';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { assetApi } from '@/services/assetApi';
import { mastersApi } from '@/services/mastersApi';

/** One action on the assets of ?ids=, such as giving them to someone. */
export default function AssetActionScreen() {
  const { kind, ids } = useLocalSearchParams<{ kind: AssetActionKind; ids: string }>();
  const action = ASSET_ACTIONS[kind];
  const branchNames = useBranchNames();
  const isAssigning = kind === 'assign';
  const { data, error, refresh } = useLoadOnFocus(
    useCallback(async () => {
      const [assets, employees, departments] = await Promise.all([
        assetApi.assets(),
        isAssigning ? assetApi.employees() : [],
        isAssigning ? mastersApi.departments() : [],
      ]);
      return { assets, employees, departmentNames: departments.map((department) => department.name) };
    }, [isAssigning]),
  );

  if (!data) {
    return (
      <View className="flex-1 bg-background">
        <ScreenHeader title={action.title} showBack />
        {error ? <LoadError error={error} onRetry={refresh} /> : <FormSkeleton label="Opening the assets" />}
      </View>
    );
  }
  const chosenIds = ids.split(',').map(Number);
  const chosen = data.assets.filter((asset) => chosenIds.includes(asset.id));
  const fitting = chosen.filter(action.isFor);
  if (fitting.length === 0) {
    return <EmptyPage title={action.title} icon={PackageX} text="This can not be done on it now." showBack />;
  }
  return (
    <AssetActionForm
      kind={kind}
      assets={fitting}
      allAssets={data.assets}
      leftOut={chosen.length - fitting.length}
      employees={data.employees}
      departmentNames={data.departmentNames}
      branchNames={branchNames}
    />
  );
}
