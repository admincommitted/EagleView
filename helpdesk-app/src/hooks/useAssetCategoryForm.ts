import { useState } from 'react';
import { router } from 'expo-router';
import { assetApi } from '@/services/assetApi';
import type { AssetCategory, AssetCategoryDraft, CategoryField } from '@/types/asset';
import { useSend } from './useSend';

const CODE_LENGTH = { min: 2, max: 6 };

/** A box while it is edited: the choices are typed in one line, and `rowId` tells the rows apart. */
export type CategoryFieldDraft = Omit<CategoryField, 'options'> & { rowId: number; optionsText: string };

type CategoryDraft = Omit<AssetCategoryDraft, 'fields'>;
type CategoryErrors = { name?: string; code?: string; boxes: Record<number, string> };

const NEW_CATEGORY: CategoryDraft = { code: '', name: '', groupName: 'Other', trackBy: 'UNIT', isActive: true };

const draftOf = ({ id, code, name, groupName, trackBy, isActive }: AssetCategory): CategoryDraft => ({
  id,
  code,
  name,
  groupName: groupName ?? 'Other',
  trackBy,
  isActive,
});

const fieldDraftOf = ({ options = [], ...field }: CategoryField, rowId: number): CategoryFieldDraft => ({
  ...field,
  rowId,
  optionsText: options.join(', '),
});

const choicesOf = (text: string) =>
  text
    .split(',')
    .map((choice) => choice.trim())
    .filter(Boolean);

function boxError({ label, type, optionsText }: CategoryFieldDraft) {
  if (!label.trim()) return 'Enter the name of the box';
  return type === 'select' && choicesOf(optionsText).length === 0 ? 'Enter the choices, with a comma between' : '';
}

/** Adds a kind of asset, or edits the one given. */
export function useAssetCategoryForm(category?: AssetCategory) {
  const [draft, setDraft] = useState<CategoryDraft>(() => (category ? draftOf(category) : NEW_CATEGORY));
  const [fields, setFields] = useState<CategoryFieldDraft[]>(() => (category?.fields ?? []).map(fieldDraftOf));
  /** the box whose settings are open */
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [errors, setErrors] = useState<CategoryErrors>({ boxes: {} });
  const { busyWith, send } = useSend<'save' | 'remove'>();

  const change = (changes: Partial<CategoryDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setErrors((current) => ({ ...current, name: undefined, code: undefined }));
  };
  const changeCode = (code: string) =>
    change({
      code: code
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, CODE_LENGTH.max),
    });

  const changeField = (rowId: number, changes: Partial<CategoryFieldDraft>) => {
    setFields((current) => current.map((field) => (field.rowId === rowId ? { ...field, ...changes } : field)));
    setErrors((current) => ({ ...current, boxes: { ...current.boxes, [rowId]: '' } }));
  };
  const addField = () => {
    const rowId = Math.max(-1, ...fields.map((field) => field.rowId)) + 1;
    setFields((current) => [...current, { rowId, label: '', type: 'text', optionsText: '' }]);
    setOpenRow(rowId);
  };
  const removeField = (rowId: number) => {
    setFields((current) => current.filter((field) => field.rowId !== rowId));
    setErrors((current) => ({ ...current, boxes: { ...current.boxes, [rowId]: '' } }));
  };
  const moveField = (rowId: number, step: -1 | 1) =>
    setFields((current) => {
      const from = current.findIndex((field) => field.rowId === rowId);
      const moved = [...current];
      [moved[from], moved[from + step]] = [moved[from + step], moved[from]];
      return moved;
    });

  const save = async () => {
    const boxes = Object.fromEntries(
      fields.map((field) => [field.rowId, boxError(field)] as const).filter(([, message]) => message),
    );
    const found: CategoryErrors = {
      name: draft.name.trim() ? undefined : 'Enter the name',
      code: draft.code.length < CODE_LENGTH.min ? '2 to 6 letters or digits' : undefined,
      boxes,
    };
    setErrors(found);
    const wrongRow = fields.find((field) => boxes[field.rowId]);
    if (wrongRow) setOpenRow(wrongRow.rowId);
    if (found.name || found.code || wrongRow) return;

    const isSaved = await send('save', async () => {
      await assetApi.saveCategory({
        ...draft,
        fields: fields.map(({ key, label, type, required, alert, optionsText }) => ({
          key,
          label: label.trim(),
          type,
          required,
          alert,
          options: choicesOf(optionsText),
        })),
      });
      return `${draft.name.trim()} saved`;
    });
    if (isSaved) router.back();
  };

  const remove = async () => {
    if (!category) return;
    const isDeleted = await send('remove', async () => {
      await assetApi.deleteCategory(category.id);
      return `${category.name} deleted`;
    });
    if (isDeleted) router.back();
  };

  return {
    draft,
    change,
    changeCode,
    fields,
    openRow,
    setOpenRow,
    changeField,
    addField,
    removeField,
    moveField,
    errors,
    busyWith,
    save,
    remove,
  };
}

export type AssetCategoryControl = ReturnType<typeof useAssetCategoryForm>;
