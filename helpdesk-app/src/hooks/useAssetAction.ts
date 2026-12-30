import { useState } from 'react';
import { router } from 'expo-router';
import {
  ASSET_ACTIONS,
  type AssetActionDraft,
  type AssetActionField,
  type AssetActionKind,
} from '@/constants/assetActions';
import { samePoAssets, tagOf } from '@/lib/assetText';
import { todayIso } from '@/lib/dates';
import { assetApi } from '@/services/assetApi';
import type { Asset, Employee } from '@/types/asset';
import { useFilePicker } from './useFilePicker';
import { useSend } from './useSend';

const FILE_LIMIT_MB = 10;
const MAX_PHOTOS = 12;

type ActionErrors = Partial<Record<AssetActionField, string>>;

function draftFor(kind: AssetActionKind, assets: Asset[]): AssetActionDraft {
  // a single asset that is given again starts with what it has now
  const known = kind === 'assign' && assets.length === 1 ? assets[0] : null;
  return {
    userId: known?.assignedUserId ?? null,
    department: known?.assignedDepartment ?? '',
    branch: known?.branch ?? '',
    vendorName: '',
    problem: '',
    serviceType: '',
    documentName: '',
    reason: '',
    date: todayIso(),
    expectedDate: '',
    warrantyTill: '',
    nextDueDate: '',
    cost: '',
    reading: '',
    remarks: '',
    wholePo: true,
  };
}

const countText = (count: number) => `${count} asset${count === 1 ? '' : 's'}`;

/** Does one action on the assets. `allAssets` is needed to find the others of the same PO. */
export function useAssetAction(kind: AssetActionKind, assets: Asset[], allAssets: Asset[], employees: Employee[]) {
  const [draft, setDraft] = useState(() => draftFor(kind, assets));
  const [errors, setErrors] = useState<ActionErrors>({});
  const { busyWith, send: sendOnce } = useSend<AssetActionKind>();
  const picker = useFilePicker({ maxFiles: kind === 'photos' ? MAX_PHOTOS : 1, maxFileMb: FILE_LIMIT_MB });

  const poAssets = kind === 'bill' && assets.length === 1 ? samePoAssets(assets[0], allAssets) : [];
  const billAssets = draft.wholePo && poAssets.length > 1 ? poAssets : assets;

  const change = (changes: Partial<AssetActionDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setErrors((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(changes).map((field) => [field, undefined])),
    }));
  };

  /** The asset goes to the department of the person too; it can still be changed. */
  const chooseEmployee = (employee: Employee | null) =>
    change({ userId: employee?.id ?? null, department: employee?.department || draft.department });

  const errorsOf = (): ActionErrors => {
    const found: ActionErrors = {};
    const need = (field: 'vendorName' | 'problem' | 'branch' | 'reason' | 'serviceType', message: string) => {
      if (!draft[field].trim()) found[field] = message;
    };
    if (kind === 'assign' && !draft.userId && !draft.department.trim()) {
      found.userId = 'Choose the employee, or enter the department';
    }
    if (kind === 'repair') {
      need('vendorName', 'Enter the repair vendor');
      need('problem', 'Write what is wrong');
    }
    if (kind === 'move') need('branch', 'Choose the branch');
    if (kind === 'discard') need('reason', 'Write why it is discarded');
    if (kind === 'service') {
      need('serviceType', 'Write what was done');
      if (draft.nextDueDate && draft.nextDueDate <= draft.date) found.nextDueDate = 'Must be after the service date';
    }
    if (['bill', 'photos', 'document'].includes(kind) && picker.files.length === 0) {
      found.files = kind === 'photos' ? 'Choose at least one photo' : 'Choose the file';
    }
    return found;
  };

  /** Answers what to tell the user when it is done. */
  const work = async (): Promise<string> => {
    const ids = assets.map((asset) => asset.id);
    const [first] = assets;
    const { date } = draft;
    const remarks = draft.remarks.trim();
    switch (kind) {
      case 'assign': {
        const { updated } = await assetApi.assign({
          ids,
          assignedUserId: draft.userId,
          department: draft.department.trim(),
          branch: draft.branch,
          date,
          remarks,
        });
        const holder = employees.find((one) => one.id === draft.userId)?.name ?? draft.department;
        return `${countText(updated)} assigned to ${holder}`;
      }
      case 'return':
        return `${countText((await assetApi.takeBack({ ids, date, remarks })).updated)} back in stock`;
      case 'repair': {
        const { vendorName, problem, expectedDate } = draft;
        const { updated } = await assetApi.sendForRepair({ ids, vendorName, problem, date, expectedDate, remarks });
        return `${countText(updated)} sent for repair`;
      }
      case 'repairBack':
        if (!first.repair) throw new Error('This asset is not with a repair vendor');
        await assetApi.closeRepair(first.repair.id, { date, cost: draft.cost, remarks });
        return `${tagOf(first)} is back from repair`;
      case 'move': {
        const { updated } = await assetApi.moveToBranch({ ids, branch: draft.branch, date, remarks });
        return updated ? `${countText(updated)} moved to ${draft.branch}` : `Already at ${draft.branch}`;
      }
      case 'bill': {
        const billIds = billAssets.map((asset) => asset.id);
        const { updated } = await assetApi.addBill(billIds, draft.warrantyTill, picker.files);
        return `Bill put on ${countText(updated)}`;
      }
      case 'discard':
        await assetApi.discard(first.id, draft.reason.trim(), picker.files);
        return `${tagOf(first)} discarded`;
      case 'photos':
        await assetApi.addPhotos(first.id, picker.files);
        return 'Photos added';
      case 'document':
        await assetApi.addDocument(first.id, draft.documentName.trim() || picker.files[0].name, picker.files);
        return 'Document added';
      case 'service': {
        const { serviceType, vendorName, cost, reading, nextDueDate } = draft;
        const line = { serviceType, serviceDate: date, vendorName, cost, reading, nextDueDate, remarks };
        await assetApi.addService(first.id, line);
        return 'Service saved';
      }
    }
  };

  const send = async () => {
    const found = errorsOf();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (await sendOnce(kind, work)) router.back();
  };

  return {
    action: ASSET_ACTIONS[kind],
    draft,
    change,
    chooseEmployee,
    errors: { ...errors, files: picker.files.length > 0 ? undefined : errors.files },
    picker,
    poAssets,
    billAssets,
    isSending: busyWith !== null,
    send,
  };
}
