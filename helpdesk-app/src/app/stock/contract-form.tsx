import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { FileCheck2 } from 'lucide-react-native';
import { EmptyPage } from '@/components/common/EmptyPage';
import { FormLoading } from '@/components/common/FormLoading';
import { ContractForm } from '@/components/stock/ContractForm';
import { ANY } from '@/constants/assets';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { assetApi } from '@/services/assetApi';

/** A new contract, or with ?id= the one to edit. The server has no call for a single one: it is looked up. */
export default function ContractFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, refresh } = useLoadOnFocus(
    useCallback(async () => {
      const [assets, contracts] = await Promise.all([
        assetApi.assets(),
        id ? assetApi.contracts({ status: ANY, type: ANY }) : [],
      ]);
      return { assets, contract: contracts.find((one) => one.id === Number(id)) };
    }, [id]),
  );
  if (!data) return <FormLoading title={id ? 'Edit Contract' : 'New Contract'} error={error} onRetry={refresh} />;
  if (id && !data.contract) {
    return <EmptyPage title="Contract" icon={FileCheck2} text="This contract was not found." showBack />;
  }
  return <ContractForm assets={data.assets} contract={data.contract} />;
}
