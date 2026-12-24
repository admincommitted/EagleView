import axiosInstance from '@/services/axiosInstance';

// the server answers { success: false, error } for a refused action
const checked = (body) => {
  if (body?.success === false) throw new Error(body.error || 'The server refused');
  return body;
};

const PDF_TIMEOUT_MS = 90 * 1000; // the first opening may have to fetch it from the government site

export const notificationsApi = {
  list: async (params) => checked((await axiosInstance.get('/notifications', { params })).data),
  markRead: async (id) => checked((await axiosInstance.put(`/notifications/${id}/read`)).data),
  markAllRead: async () => checked((await axiosInstance.put('/notifications/read-all')).data),
  remove: async (id) => checked((await axiosInstance.delete(`/notifications/${id}`)).data),
  pdf: async (id) => (await axiosInstance.get(`/notifications/${id}/pdf`, { responseType: 'blob', timeout: PDF_TIMEOUT_MS })).data,
  clearRead: async () => checked((await axiosInstance.delete('/notifications/clear-read')).data),
};

export const NOTIFICATIONS_REFRESH_MS = 2 * 60 * 1000;

// The bell and the Live Alerts ticker tell each other when alerts are read or removed.
const CHANGED_EVENT = 'notifications-changed';

export const announceNotificationsChanged = (source) => window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: { source } }));

export function onNotificationsChangedElsewhere(source, handler) {
  const listener = (event) => { if (event.detail?.source !== source) handler(); };
  window.addEventListener(CHANGED_EVENT, listener);
  return () => window.removeEventListener(CHANGED_EVENT, listener);
}

export const isInAppLink = (link) => /^\/[^/]/.test(link || '');

// alerts EagleView makes by itself may point to a government page; a link typed by a user in a broadcast may not
const SYSTEM_SENDERS = ['SYSTEM', 'Customs Updates', 'Validity Alerts'];
const isWebLink = (alert) => /^https?:\/\/[^\s]+$/i.test(alert.link || '') && SYSTEM_SENDERS.includes(alert.sentBy);

// a PDF, a CBIC notification, an ICEGATE advisory, or an entry whose PDF the server kept under a mark (#pdf-)
const PDF_LINK = /\.pdf([?#]|$)|\/view-pdf\/|#pdf-|^https?:\/\/www\.icegate\.gov\.in\/[^#?]/i;
const OPEN_PDF_EVENT = 'open-alert-pdf';

export function onOpenAlertPdf(handler) {
  const listener = (event) => handler(event.detail);
  window.addEventListener(OPEN_PDF_EVENT, listener);
  return () => window.removeEventListener(OPEN_PDF_EVENT, listener);
}

/**
 * Opens what an alert points to: a screen of EagleView here, a notification's PDF in a window over the screen
 * (AlertPdfViewer), any other web page in a new tab. False when it has no link.
 */
export function openAlertLink(alert) {
  if (isInAppLink(alert.link)) {
    window.location.assign(alert.link);
    return true;
  }
  if (isWebLink(alert) && PDF_LINK.test(alert.link)) {
    window.dispatchEvent(new CustomEvent(OPEN_PDF_EVENT, { detail: alert }));
    return true;
  }
  if (isWebLink(alert)) {
    window.open(alert.link, '_blank', 'noopener,noreferrer');
    return true;
  }
  return false;
}
