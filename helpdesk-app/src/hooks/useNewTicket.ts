import { useRef, useState } from 'react';
import { router } from 'expo-router';
import type { TicketPriority } from '@/constants/tickets';
import { errorMessage } from '@/services/axiosInstance';
import { helpdeskApi } from '@/services/helpdeskApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import { showToast } from '@/store/toastStore';
import type { CategoryType, DeskAsset } from '@/types/helpdesk';
import { useBranchNames } from './useBranchNames';
import { useFilePicker } from './useFilePicker';

interface TicketForm {
  type: CategoryType;
  categoryId: string | null;
  priority: TicketPriority;
  subject: string;
  description: string;
  branch: string;
  asset: DeskAsset | null;
}

/** presetAsset: the asset the ticket is about, when it is raised from My Assets */
export function useNewTicket(presetAsset: DeskAsset | null) {
  const me = useHelpdeskStore((state) => state.me);
  const [form, setForm] = useState<TicketForm>({
    type: 'IT',
    categoryId: null,
    priority: 'NORMAL',
    subject: '',
    description: '',
    branch: me?.branch ?? '',
    asset: presetAsset,
  });
  const [errors, setErrors] = useState<{ categoryId?: string; subject?: string }>({});
  const branchNames = useBranchNames();
  const [isSending, setIsSending] = useState(false);
  // a second quick tap comes before isSending is drawn, and must not raise the ticket twice
  const isSent = useRef(false);
  const picker = useFilePicker();

  const change = (changes: Partial<TicketForm>) => {
    setForm((current) => ({ ...current, ...changes }));
    setErrors((current) => ({
      categoryId: changes.categoryId ? undefined : current.categoryId,
      subject: changes.subject ? undefined : current.subject,
    }));
  };
  const changeType = (type: CategoryType) => {
    if (type !== form.type) change({ type, categoryId: null });
  };

  const categoryOptions = (me?.categories ?? [])
    .filter((category) => category.isActive && category.type === form.type)
    .map((category) => ({ value: String(category.id), label: category.name }));

  const branchOptions = [...new Set([form.branch, ...branchNames])]
    .filter(Boolean)
    .map((name) => ({ value: name, label: name }));

  const send = async () => {
    const subject = form.subject.trim();
    if (!form.categoryId || !subject) {
      setErrors({
        categoryId: form.categoryId ? undefined : 'Choose the category',
        subject: subject ? undefined : 'Write in one line what the problem is',
      });
      return;
    }
    if (isSent.current) return;
    isSent.current = true;
    setIsSending(true);
    try {
      const ticket = await helpdeskApi.createTicket(
        {
          categoryId: form.categoryId,
          priority: form.priority,
          // tickets are kept in capitals, as the web form writes them
          subject: subject.toUpperCase(),
          description: form.description.trim().toUpperCase(),
          branch: form.branch,
          assetId: form.asset ? String(form.asset.id) : '',
        },
        picker.files,
      );
      showToast('success', `${ticket.ticketNo} raised`);
      router.replace({ pathname: '/ticket/[id]', params: { id: ticket.id } });
    } catch (error) {
      isSent.current = false;
      setIsSending(false);
      showToast('error', errorMessage(error));
    }
  };

  return { form, change, changeType, errors, categoryOptions, branchOptions, picker, isSending, send };
}
