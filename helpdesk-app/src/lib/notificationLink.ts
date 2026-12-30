import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { errorMessage } from '@/services/axiosInstance';
import { openServerFile } from '@/services/serverFiles';
import { showToast } from '@/store/toastStore';
import type { AppNotification } from '@/types/notification';

export type NotificationTarget = 'ticket' | 'pdf' | 'web' | null;

const TICKET_LINK = /^\/helpdesk\?ticket=(\d+)/;
// the alerts EagleView makes by itself may point to a government page; a link typed by a user may not
const SYSTEM_SENDERS = ['SYSTEM', 'Customs Updates', 'Validity Alerts'];
const WEB_LINK = /^https?:\/\/\S+$/i;
// the same links that the web opens as a PDF
const PDF_LINK = /\.pdf([?#]|$)|\/view-pdf\/|#pdf-|^https?:\/\/www\.icegate\.gov\.in\/[^#?]/i;

/** What a press on the notification opens; null when it has nothing this app can show. */
export function targetOf({ link, sentBy }: AppNotification): NotificationTarget {
  if (!link) return null;
  if (TICKET_LINK.test(link)) return 'ticket';
  if (!WEB_LINK.test(link) || !SYSTEM_SENDERS.includes(sentBy ?? '')) return null;
  return PDF_LINK.test(link) ? 'pdf' : 'web';
}

async function openPdf({ id, title, link }: AppNotification) {
  try {
    await openServerFile({ id, name: title, url: `/api/notifications/${id}/pdf` }, `notification-${id}.pdf`);
  } catch {
    // the server could not fetch it, or no app here shows a PDF: the government page itself
    await Linking.openURL(link ?? '');
  }
}

export async function openNotification(notification: AppNotification) {
  const target = targetOf(notification);
  const link = notification.link ?? '';
  try {
    if (target === 'ticket')
      router.push({ pathname: '/ticket/[id]', params: { id: TICKET_LINK.exec(link)?.[1] ?? '' } });
    if (target === 'pdf') await openPdf(notification);
    if (target === 'web') await Linking.openURL(link);
  } catch (error) {
    showToast('error', errorMessage(error));
  }
}
