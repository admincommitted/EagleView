import {
  Camera,
  FileText,
  FileUp,
  MapPin,
  Trash2,
  Undo2,
  UserPlus,
  Wrench,
  type LucideIcon,
  PackageCheck,
  ClipboardPlus,
} from 'lucide-react-native';
import { isInUse } from '@/lib/assetText';
import type { Asset } from '@/types/asset';

export type AssetActionKind =
  'assign' | 'return' | 'repair' | 'repairBack' | 'move' | 'bill' | 'discard' | 'photos' | 'document' | 'service';

/** What is typed for an action; each action uses some of it. */
export interface AssetActionDraft {
  userId: number | null;
  department: string;
  branch: string;
  vendorName: string;
  problem: string;
  serviceType: string;
  documentName: string;
  reason: string;
  date: string;
  expectedDate: string;
  warrantyTill: string;
  nextDueDate: string;
  cost: string;
  reading: string;
  remarks: string;
  /** the bill goes on every asset of the same PO */
  wholePo: boolean;
}

export type AssetActionField = keyof AssetActionDraft | 'files';

interface AssetAction {
  label: string;
  /** what the page is called and its button says */
  title: string;
  icon: LucideIcon;
  fields: AssetActionField[];
  isFor: (asset: Asset) => boolean;
  isDanger?: boolean;
  /** the name of the date box; "Date" without it */
  dateLabel?: string;
}

const isFree = (asset: Asset) => isInUse(asset) && !asset.repair;

export const ASSET_ACTIONS: Record<AssetActionKind, AssetAction> = {
  assign: {
    label: 'Assign',
    title: 'Assign',
    icon: UserPlus,
    fields: ['userId', 'department', 'branch', 'date', 'remarks'],
    isFor: isFree,
  },
  return: {
    label: 'Return',
    title: 'Return to stock',
    icon: Undo2,
    fields: ['date', 'remarks'],
    isFor: (asset) => asset.status === 'ASSIGNED',
  },
  repair: {
    label: 'Repair',
    title: 'Send for repair',
    icon: Wrench,
    fields: ['vendorName', 'problem', 'date', 'expectedDate', 'remarks'],
    isFor: isFree,
    dateLabel: 'Sent on',
  },
  repairBack: {
    label: 'Back from repair',
    title: 'Back from repair',
    icon: PackageCheck,
    fields: ['date', 'cost', 'remarks'],
    isFor: (asset) => Boolean(asset.repair),
    dateLabel: 'Back on',
  },
  move: {
    label: 'Move',
    title: 'Move to branch',
    icon: MapPin,
    fields: ['branch', 'date', 'remarks'],
    isFor: isInUse,
  },
  bill: {
    label: 'Bill',
    title: 'Upload bill',
    icon: FileText,
    fields: ['files', 'warrantyTill', 'wholePo'],
    isFor: () => true,
  },
  discard: {
    label: 'Discard',
    title: 'Discard asset',
    icon: Trash2,
    fields: ['reason', 'files'],
    isFor: isInUse,
    isDanger: true,
  },
  photos: { label: 'Add photos', title: 'Add photos', icon: Camera, fields: ['files'], isFor: () => true },
  document: {
    label: 'Add document',
    title: 'Add document',
    icon: FileUp,
    fields: ['documentName', 'files'],
    isFor: () => true,
  },
  service: {
    label: 'Add service',
    title: 'Add service',
    icon: ClipboardPlus,
    fields: ['serviceType', 'date', 'vendorName', 'cost', 'reading', 'nextDueDate', 'remarks'],
    isFor: () => true,
  },
};

/** The buttons below an asset, and below several ticked ones. */
export const CARD_ACTIONS: AssetActionKind[] = ['assign', 'return', 'repairBack', 'repair', 'move', 'bill', 'discard'];
export const TICKED_ACTIONS: AssetActionKind[] = ['assign', 'return', 'repair', 'move', 'bill'];
