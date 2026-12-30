import type { PickedFile } from '@/types/helpdesk';

/** Photos over a weak mobile network, and the mails the server sends meanwhile, need longer than the usual 30 seconds. */
export const LONG_TIMEOUT_MS = 3 * 60 * 1000;

/** Text and files travel together as a form, as from the web. */
export function fileForm(fields: object, files: PickedFile[], fileField: string) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value) form.append(key, String(value));
  });
  files.forEach(({ webFile, uri, name, type }) => {
    // React Native reads the file from its uri; its FormData takes this object where the browser type wants a Blob
    form.append(fileField, webFile ?? ({ uri, name, type } as unknown as Blob));
  });
  return form;
}
