import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { DEFAULT_BRANCH, PO_CATEGORIES, type PoPriority } from '@/constants/purchase';
import { itemDraftOf, itemErrorsOf, NEW_ITEM, type ItemErrors } from '@/lib/purchaseText';
import { errorMessage } from '@/services/axiosInstance';
import { mastersApi } from '@/services/mastersApi';
import { purchaseApi } from '@/services/purchaseApi';
import { showToast } from '@/store/toastStore';
import type { Department, PoFields, PoItemDraft, PurchaseOrder } from '@/types/purchase';
import { useBranchNames } from './useBranchNames';
import { useFilePicker } from './useFilePicker';
import { useLoadOnFocus } from './useLoadOnFocus';

const QUOTATION_LIMITS = { maxFiles: 1, maxFileMb: 20 };

interface PoForm {
  vendorId: number | null;
  /** null until one is chosen: the first branch is used */
  branch: string | null;
  category: string;
  priority: PoPriority;
  justification: string;
}

interface OpenItem {
  draft: PoItemDraft;
  /** the item it replaces; null = a new one */
  index: number | null;
}

type PoErrors = Partial<Record<'vendorId' | 'items' | 'justification', string>>;

const formOf = (order?: PurchaseOrder): PoForm => ({
  vendorId: order?.VendorID ?? order?.Vendor?.id ?? null,
  branch: order?.branch || null,
  category: order?.category || PO_CATEGORIES[0],
  priority: order?.priority === 'Urgent' ? 'Urgent' : 'Normal',
  justification: order?.justification ?? '',
});

const withCurrent = (names: string[], current: string) => (names.includes(current) ? names : [...names, current]);
const optionsOf = (names: string[]) => names.map((name) => ({ value: name, label: name }));

/** Makes a purchase order, or changes the one given. */
export function usePoForm(order?: PurchaseOrder) {
  const [form, setForm] = useState(() => formOf(order));
  const [items, setItems] = useState<PoItemDraft[]>(() => order?.items.map(itemDraftOf) ?? []);
  const [openItem, setOpenItem] = useState<OpenItem | null>(order ? null : { draft: NEW_ITEM, index: null });
  const [itemErrors, setItemErrors] = useState<ItemErrors>({});
  const [errors, setErrors] = useState<PoErrors>({});
  const [departments, setDepartments] = useState<Department[]>([]);
  const [isSending, setIsSending] = useState(false);
  const isBusy = useRef(false);
  const picker = useFilePicker(QUOTATION_LIMITS);
  const branchNames = useBranchNames();
  // a vendor may have been added on the page opened from here
  const vendorList = useLoadOnFocus(purchaseApi.vendors);

  useEffect(() => {
    const load = async () => {
      try {
        setDepartments(await mastersApi.departments());
      } catch {
        // the server takes an item without a department too
      }
    };
    void load();
  }, []);

  const branch = form.branch ?? branchNames[0] ?? DEFAULT_BRANCH;
  const vendor =
    vendorList.data?.find(({ id }) => id === form.vendorId) ??
    (order?.VendorID === form.vendorId ? order.Vendor : null);

  const change = (changes: Partial<PoForm>) => {
    setForm((current) => ({ ...current, ...changes }));
    setErrors((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(changes).map((field) => [field, undefined])),
    }));
  };

  const showItem = (index: number | null) => {
    setItemErrors({});
    setErrors((current) => ({ ...current, items: undefined }));
    setOpenItem({ index, draft: index === null ? NEW_ITEM : items[index] });
  };
  const closeItem = () => setOpenItem(null);
  const changeItem = (changes: Partial<PoItemDraft>) => {
    setOpenItem((current) => current && { ...current, draft: { ...current.draft, ...changes } });
    setItemErrors((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(changes).map((field) => [field, undefined])),
    }));
  };
  const saveItem = () => {
    if (!openItem) return;
    const { draft, index } = openItem;
    const found = itemErrorsOf(draft, departments.length > 0);
    setItemErrors(found);
    if (Object.keys(found).length > 0) return;
    // items are kept in capitals, as everywhere in EagleView
    const saved = {
      ...draft,
      itemName: draft.itemName.trim().toUpperCase(),
      employeeName: draft.employeeName.trim().toUpperCase(),
    };
    setItems((current) =>
      index === null ? [...current, saved] : current.map((one, at) => (at === index ? saved : one)),
    );
    setErrors((current) => ({ ...current, items: undefined }));
    closeItem();
  };
  const removeItem = (index: number) => setItems((current) => current.filter((_, at) => at !== index));

  const errorsOf = (): PoErrors => {
    const found: PoErrors = {};
    if (!form.vendorId) found.vendorId = 'Choose the vendor';
    const wrongItem = items.findIndex((item) => Object.keys(itemErrorsOf(item, false)).length > 0);
    if (openItem?.draft.itemName.trim()) found.items = 'Add the open item to the list first, or cancel it';
    else if (items.length === 0) found.items = 'Add at least one item';
    else if (wrongItem >= 0) found.items = `Check the quantity, price and GST of item ${wrongItem + 1}`;
    if (!form.justification.trim()) found.justification = 'Write why it is needed';
    return found;
  };

  const send = async () => {
    // two POs must never come from two quick taps
    if (isBusy.current) return;
    const found = errorsOf();
    setErrors(found);
    const [firstError] = Object.values(found);
    if (firstError || !form.vendorId) {
      showToast('error', firstError ?? 'Choose the vendor');
      return;
    }
    const fields: PoFields = {
      vendorId: form.vendorId,
      branch,
      category: form.category,
      priority: form.priority,
      justification: form.justification.trim(),
      items: JSON.stringify(
        items.map((item) => ({
          ...item,
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          gstRate: Number(item.gstRate),
        })),
      ),
    };
    isBusy.current = true;
    setIsSending(true);
    try {
      if (order) {
        await purchaseApi.changeOrder(order.id, fields, picker.files);
        showToast('success', `${order.poNumber} changed and sent for approval again`);
      } else {
        const { poNumber } = await purchaseApi.createOrder(fields, picker.files);
        showToast('success', `${poNumber} made and sent for approval`);
      }
      router.back();
    } catch (failure) {
      showToast('error', errorMessage(failure));
    } finally {
      isBusy.current = false;
      setIsSending(false);
    }
  };

  return {
    form,
    change,
    errors,
    branch,
    branchOptions: optionsOf(withCurrent(branchNames, branch)),
    categoryOptions: optionsOf(withCurrent(PO_CATEGORIES, form.category)),
    vendor,
    vendorList,
    departments,
    items,
    openItem,
    itemErrors,
    showItem,
    changeItem,
    saveItem,
    closeItem,
    removeItem,
    picker,
    isSending,
    send,
  };
}

export type PoFormControl = ReturnType<typeof usePoForm>;
