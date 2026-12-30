import { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { errorMessage } from '@/services/axiosInstance';
import { showToast } from '@/store/toastStore';
import type { PickedFile } from '@/types/helpdesk';

// the limits of the server for a ticket
const TICKET_LIMITS = { maxFiles: 6, maxFileMb: 10 };
const PHOTO_QUALITY = 0.7;

const fromPhoto = (photo: ImagePicker.ImagePickerAsset, index: number): PickedFile => ({
  uri: photo.uri,
  name: photo.fileName || `photo_${Date.now()}_${index + 1}.jpg`,
  type: photo.mimeType || 'image/jpeg',
  size: photo.fileSize,
  webFile: photo.file as File | undefined,
});

const fromDocument = (document: DocumentPicker.DocumentPickerAsset): PickedFile => ({
  uri: document.uri,
  name: document.name,
  type: document.mimeType || 'application/pdf',
  size: document.size,
  webFile: document.file,
});

/** The photos and PDFs chosen for a ticket or a PO, before they are sent. */
export function useFilePicker({ maxFiles, maxFileMb } = TICKET_LIMITS) {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const free = maxFiles - files.length;
  const tooMany = maxFiles === 1 ? 'Only one file can be added' : `At most ${maxFiles} files can be added`;

  const add = (picked: PickedFile[]) => {
    const small = picked.filter((file) => (file.size ?? 0) <= maxFileMb * 1024 * 1024);
    if (small.length < picked.length) showToast('error', `A file can be at most ${maxFileMb} MB`);
    else if (small.length > free) showToast('error', tooMany);
    setFiles((current) => [...current, ...small].slice(0, maxFiles));
  };

  const pick = async (choose: () => Promise<PickedFile[]>) => {
    if (free <= 0) {
      showToast('error', tooMany);
      return;
    }
    try {
      add(await choose());
    } catch (error) {
      showToast('error', errorMessage(error));
    }
  };

  const takePhoto = () =>
    pick(async () => {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) throw new Error("Allow the camera for this app in the phone's settings");
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: PHOTO_QUALITY });
      return (result.assets ?? []).map(fromPhoto);
    });

  const choosePhotos = () =>
    pick(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: PHOTO_QUALITY,
        allowsMultipleSelection: maxFiles > 1,
        selectionLimit: free,
      });
      return (result.assets ?? []).map(fromPhoto);
    });

  const choosePdf = () =>
    pick(async () => {
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', multiple: maxFiles > 1 });
      return (result.assets ?? []).map(fromDocument);
    });

  const remove = (uri: string) => setFiles((current) => current.filter((file) => file.uri !== uri));

  const clear = () => setFiles([]);

  return { files, takePhoto, choosePhotos, choosePdf, remove, clear };
}

export type FilePicker = ReturnType<typeof useFilePicker>;
