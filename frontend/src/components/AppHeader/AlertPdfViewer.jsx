import { useEffect, useState } from 'react';
import { Download, ExternalLink, Loader2, Maximize2 } from 'lucide-react';
import { blobErrorMessage, downloadBlob } from '@/lib/download';
import { notificationsApi, onOpenAlertPdf } from '@/services/notificationsApi';
import { Button, Modal } from '@/components/ui';

const MAX_NAME_LENGTH = 100;
const fileNameOf = (title) => `${String(title || 'Notification').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_NAME_LENGTH)}.pdf`;

const openTab = (address) => window.open(address, '_blank', 'noopener,noreferrer');

function useAlertPdf(id) {
  const [pdf, setPdf] = useState({ blob: null, url: '', error: '' });
  useEffect(() => {
    let alive = true;
    let url = '';
    const load = async () => {
      try {
        const blob = await notificationsApi.pdf(id);
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setPdf({ blob, url, error: '' });
      } catch (error) {
        const message = await blobErrorMessage(error);
        if (alive) setPdf({ blob: null, url: '', error: message });
      }
    };
    load();
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  return pdf;
}

function PdfWindow({ alert, onClose }) {
  const { blob, url, error } = useAlertPdf(alert.id);
  return (
    <Modal open onClose={onClose} width={1000} title={alert.title} className="tw:h-[min(92vh,1100px)]" bodyClassName="tw:p-0 tw:gap-0 tw:overflow-hidden tw:rounded-b-xl">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-3 tw:py-2">
        <p className="tw:m-0 tw:w-full tw:text-entry tw:sm:w-auto tw:sm:flex-1 tw:font-semibold tw:normal-case">{alert.message}</p>
        <Button variant="secondary" disabled={!url} onClick={() => downloadBlob(blob, fileNameOf(alert.title))}><Download /> Download</Button>
        <Button variant="secondary" disabled={!url} onClick={() => openTab(url)}><Maximize2 /> Full page</Button>
        <Button variant="secondary" onClick={() => openTab(alert.link)}><ExternalLink /> Government site</Button>
      </div>
      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:bg-page tw:normal-case">
        {url && <iframe title={alert.title} src={url} className="tw:h-full tw:w-full tw:flex-1 tw:border-0" />}
        {error && <p role="alert" className="tw:m-0 tw:p-4 tw:text-entry tw:text-destructive">{error}. Use &quot;Government site&quot; to open it there.</p>}
        {!url && !error && <p className="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:p-4 tw:text-entry tw:text-muted-foreground"><Loader2 className="tw:size-4 tw:animate-spin" /> Opening the PDF...</p>}
      </div>
    </Modal>
  );
}

/** The PDF of a customs notification, opened from the bell or the Live Alerts strip. */
export function AlertPdfViewer() {
  const [alert, setAlert] = useState(null);
  useEffect(() => onOpenAlertPdf(setAlert), []);
  return alert ? <PdfWindow key={alert.id} alert={alert} onClose={() => setAlert(null)} /> : null;
}
