import { useState } from 'react';
import { router } from 'expo-router';
import { amountText } from '@/lib/assetText';
import { assetApi } from '@/services/assetApi';
import type { ContractFields, ContractLine } from '@/types/asset';
import { useFilePicker } from './useFilePicker';
import { useSend } from './useSend';

const ONE_FILE = { maxFiles: 1, maxFileMb: 10 };

type ContractErrors = Partial<Record<keyof ContractFields | 'assetIds', string>>;

const textOf = (value: string | number | null | undefined) => String(value ?? '');

const fieldsOf = (contract?: ContractLine): ContractFields => ({
  contractType: contract?.contractType ?? 'AMC',
  vendorName: textOf(contract?.vendorName),
  contractNo: textOf(contract?.contractNo),
  startDate: textOf(contract?.startDate),
  endDate: textOf(contract?.endDate),
  amount: textOf(contract?.amount),
  visitsPerYear: textOf(contract?.visitsPerYear),
  contactName: textOf(contract?.contactName),
  contactPhone: textOf(contract?.contactPhone),
  remarks: textOf(contract?.remarks),
});

/** Adds a contract, or edits the one given. */
export function useContractForm(contract?: ContractLine) {
  const [draft, setDraft] = useState(() => fieldsOf(contract));
  const [isActive, setIsActive] = useState(contract?.isActive ?? true);
  const [assetIds, setAssetIds] = useState<number[]>(() => (contract?.assets ?? []).map((asset) => asset.id));
  const [errors, setErrors] = useState<ContractErrors>({});
  const picker = useFilePicker(ONE_FILE);
  const { busyWith, send } = useSend<'save' | 'remove'>();

  const change = <Field extends keyof ContractFields>(field: Field, value: ContractFields[Field]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const toggleAsset = (id: number) => {
    setAssetIds((current) => (current.includes(id) ? current.filter((one) => one !== id) : [...current, id]));
    setErrors((current) => ({ ...current, assetIds: undefined }));
  };

  const errorsOf = (): ContractErrors => ({
    ...(draft.endDate ? {} : { endDate: 'Choose the end date' }),
    ...(draft.endDate && draft.startDate > draft.endDate ? { endDate: 'Before the start date' } : {}),
    ...(assetIds.length > 0 ? {} : { assetIds: 'Tick the assets it covers' }),
  });

  const save = async () => {
    const found = errorsOf();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const isSaved = await send('save', async () => {
      await assetApi.saveContract(draft, isActive, assetIds, picker.files, contract?.id);
      return 'Contract saved';
    });
    if (isSaved) router.back();
  };

  const remove = async () => {
    if (!contract) return;
    const isDeleted = await send('remove', async () => {
      await assetApi.deleteContract(contract.id);
      return 'Contract deleted';
    });
    if (isDeleted) router.back();
  };

  return {
    draft,
    change,
    changeAmount: (amount: string) => change('amount', amountText(amount)),
    isActive,
    setIsActive,
    assetIds,
    toggleAsset,
    errors,
    picker,
    busyWith,
    save,
    remove,
  };
}
