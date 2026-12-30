import { useState } from 'react';
import { router } from 'expo-router';
import { SLIPS, type SlipKind } from '@/constants/consumables';
import { stockAt } from '@/lib/consumableText';
import { todayIso } from '@/lib/dates';
import { consumableApi, type SlipLine } from '@/services/consumableApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { ConsumableStock, SlipFields, SlipLineDraft } from '@/types/consumable';
import { useSend } from './useSend';

type FieldErrors = Partial<Record<keyof SlipFields, string>>;
type LineErrors = Record<number, { itemId?: string; qty?: string }>;

const emptyLine = (key: number): SlipLineDraft => ({ key, itemId: null, qty: '', rate: '' });

function fieldErrorsOf(kind: SlipKind, fields: SlipFields): FieldErrors {
  const errors: FieldErrors = {};
  if (kind === 'transfer') {
    if (!fields.fromBranch) errors.fromBranch = 'Choose the branch';
    if (!fields.toBranch) errors.toBranch = 'Choose the branch';
    else if (fields.toBranch.toUpperCase() === fields.fromBranch.toUpperCase()) errors.toBranch = 'The same branch';
  } else if (!fields.branch) {
    errors.branch = 'Choose the branch';
  }
  if (kind === 'issue' && !fields.issuedTo.trim() && !fields.department) {
    errors.issuedTo = 'Enter the employee or the department';
  }
  if (kind === 'adjust' && !fields.reason.trim()) errors.reason = 'Write the reason';
  return errors;
}

function lineErrorsOf(kind: SlipKind, lines: SlipLineDraft[]): LineErrors {
  const errors: LineErrors = {};
  lines.forEach(({ key, itemId, qty }) => {
    // nothing left on the shelf is a count too
    const isQtyFine = kind === 'adjust' ? qty !== '' && Number(qty) >= 0 : Number(qty) > 0;
    if (itemId && isQtyFine) return;
    errors[key] = {
      ...(itemId ? {} : { itemId: 'Choose the item' }),
      ...(isQtyFine ? {} : { qty: kind === 'adjust' ? 'Enter the count' : 'Above 0' }),
    };
  });
  return errors;
}

/** One slip with several items: stock in, issue, transfer or physical count. */
export function useSlipForm(kind: SlipKind, stock: ConsumableStock[]) {
  const [fields, setFields] = useState<SlipFields>(() => {
    const ownBranch = useHelpdeskStore.getState().me?.branch ?? '';
    return {
      branch: ownBranch,
      fromBranch: ownBranch,
      toBranch: '',
      date: todayIso(),
      vendorName: '',
      billNo: '',
      issuedTo: '',
      department: '',
      purpose: '',
      reason: '',
      remarks: '',
    };
  });
  const [lines, setLines] = useState<SlipLineDraft[]>([emptyLine(1)]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [lineErrors, setLineErrors] = useState<LineErrors>({});
  const { busyWith, send } = useSend<'save'>();
  const branch = kind === 'transfer' ? fields.fromBranch : fields.branch;

  const change = (changes: Partial<SlipFields>) => {
    setFields((current) => ({ ...current, ...changes }));
    setErrors((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(changes).map((field) => [field, undefined])),
      // either of the two is enough
      ...('department' in changes ? { issuedTo: undefined } : {}),
    }));
  };

  const changeLine = (key: number, changes: Partial<SlipLineDraft>) => {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...changes } : line)));
    setLineErrors((current) => ({
      ...current,
      [key]: { ...current[key], ...Object.fromEntries(Object.keys(changes).map((field) => [field, undefined])) },
    }));
  };
  const addLine = () => setLines((current) => [...current, emptyLine((current.at(-1)?.key ?? 0) + 1)]);
  const removeLine = (key: number) => {
    setLines((current) => current.filter((line) => line.key !== key));
    setLineErrors((current) => ({ ...current, [key]: {} }));
  };

  const save = async () => {
    const foundFields = fieldErrorsOf(kind, fields);
    const foundLines = lineErrorsOf(kind, lines);
    setErrors(foundFields);
    setLineErrors(foundLines);
    if (Object.keys(foundFields).length > 0 || Object.keys(foundLines).length > 0) return;
    const sentLines = lines.flatMap(({ itemId, qty, rate }): SlipLine[] => {
      if (!itemId) return [];
      return [kind === 'adjust' ? { itemId, countedQty: qty } : { itemId, qty, rate: rate || '0' }];
    });
    const isSaved = await send('save', async () => {
      const { refNo } = await consumableApi.saveSlip(kind, { ...fields, lines: sentLines });
      return refNo ? `${SLIPS[kind].title} saved: ${refNo}` : 'Nothing to change: the count matches the books';
    });
    if (isSaved) router.back();
  };

  return {
    fields,
    change,
    errors,
    lines,
    lineErrors,
    changeLine,
    addLine,
    removeLine,
    /** null until the item and the branch are chosen */
    stockOf: (itemId: number | null) => (itemId && branch ? stockAt(stock, itemId, branch) : null),
    /** the first thing that is wrong, for the foot of the page */
    firstError:
      Object.values(errors).find(Boolean) ??
      Object.values(lineErrors)
        .flatMap((line) => Object.values(line))
        .find(Boolean),
    total: lines.reduce((sum, line) => sum + Number(line.qty) * Number(line.rate), 0),
    isSaving: busyWith !== null,
    save,
  };
}

export type SlipFormControl = ReturnType<typeof useSlipForm>;
