import { Directory, File, Paths } from 'expo-file-system';
import { useAuthStore } from '@/store/authStore';
import { serverAddress } from './serverAddress';

/** A file in the server's uploads, such as a photo of a ticket or the quotation of a PO. */
export interface ServerFile {
  id: number;
  name: string | null;
  url: string;
}

/** The address of the file with the login it needs, for a picture or a download. */
export const fileSource = (url: string) => ({
  // some names have spaces and other signs in them
  uri: `${serverAddress()}${url.split('/').map(encodeURIComponent).join('/')}`,
  headers: { Authorization: `Bearer ${useAuthStore.getState().token}` },
});

/** Saves the file on the phone and opens it in the phone's own viewer. A download to a file cannot go through axios. */
export async function openServerFile(file: ServerFile, savedAs?: string) {
  const { uri, headers } = fileSource(file.url);
  const folder = new Directory(Paths.cache, 'server-files');
  folder.create({ intermediates: true, idempotent: true });
  const savedName = (savedAs ?? file.url.split('/').pop() ?? String(file.id)).replace(/[^\w.-]/g, '_');
  const saved = await File.downloadFileAsync(uri, new File(folder, savedName), { headers, idempotent: true });
  if (!(await saved.canPreview())) throw new Error('No app on this phone can open this file');
  await saved.preview({ title: file.name ?? undefined });
}
