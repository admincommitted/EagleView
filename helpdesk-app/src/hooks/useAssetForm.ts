import { useState } from 'react';
import { router } from 'expo-router';
import { amountText, assetDraftOf, tagOf } from '@/lib/assetText';
import { assetApi } from '@/services/assetApi';
import type { Asset, AssetCategory, AssetDraft } from '@/types/asset';
import { useSend } from './useSend';

const AMOUNTS: (keyof AssetDraft)[] = ['purchaseValue', 'rentAmount'];

export interface AssetErrors {
  categoryId?: string;
  assetName?: string;
  /** by the key of the category's box */
  details: Record<string, string>;
}

/** Adds an asset, or edits the one given. */
export function useAssetForm(categories: AssetCategory[], asset?: Asset) {
  const [draft, setDraft] = useState<AssetDraft>(() => assetDraftOf(asset));
  const [errors, setErrors] = useState<AssetErrors>({ details: {} });
  const { busyWith, send } = useSend<'save'>();

  const category = categories.find((one) => String(one.id) === draft.categoryId);
  // a category that was switched off stays on its old assets
  const offered = categories.filter((one) => one.isActive || one === category);

  const change = <Field extends keyof AssetDraft>(field: Field, value: AssetDraft[Field]) => {
    const kept = AMOUNTS.includes(field) ? (amountText(String(value)) as AssetDraft[Field]) : value;
    setDraft((current) => ({ ...current, [field]: kept }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const changeDetail = (key: string, value: string) => {
    setDraft((current) => ({ ...current, details: { ...current.details, [key]: value } }));
    setErrors((current) => ({ ...current, details: { ...current.details, [key]: '' } }));
  };

  const errorsOf = (): AssetErrors => ({
    ...(draft.categoryId ? {} : { categoryId: 'Choose the category' }),
    ...(draft.assetName.trim() ? {} : { assetName: 'Enter the name of the asset' }),
    details: Object.fromEntries(
      (category?.fields ?? [])
        .filter((field) => field.key && field.required && !draft.details[field.key]?.trim())
        .map((field) => [field.key, `${field.label} is needed`]),
    ),
  });

  const save = async () => {
    const found = errorsOf();
    setErrors(found);
    if (found.categoryId || found.assetName || Object.keys(found.details).length > 0) return;
    const isSaved = await send('save', async () => `${tagOf(await assetApi.saveAsset(draft, asset?.id))} saved`);
    if (isSaved) router.back();
  };

  return { draft, change, changeDetail, errors, category, offered, isSaving: busyWith !== null, save };
}

export type AssetFormControl = ReturnType<typeof useAssetForm>;
