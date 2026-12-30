import { useState } from 'react';
import { Image } from 'expo-image';
import { FileText } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { isPhoto } from '@/lib/ticketText';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/axiosInstance';
import { fileSource, openServerFile, type ServerFile } from '@/services/serverFiles';
import { showToast } from '@/store/toastStore';
import { PhotoViewer } from './PhotoViewer';

const PHOTO_SIZE = 120;

/** A photo or PDF kept on the server: a photo opens in the app, a PDF in the phone's own viewer. */
export function FileTile({ file }: { file: ServerFile }) {
  const [isShown, setIsShown] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const name = file.name || 'File';
  const photo = isPhoto(file.url);

  const openOutside = async () => {
    setIsOpening(true);
    try {
      await openServerFile(file);
    } catch (error) {
      showToast('error', errorMessage(error));
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <>
      <Pressable
        role="button"
        accessibilityLabel={`Open ${name}`}
        disabled={isOpening}
        onPress={photo ? () => setIsShown(true) : openOutside}
        // grey while a photo is still loading
        className={cn(
          'overflow-hidden rounded-xl border border-border active:opacity-80',
          photo ? 'bg-border' : 'bg-card',
        )}
      >
        {photo ? (
          <Image
            source={fileSource(file.url)}
            style={{ width: PHOTO_SIZE, height: PHOTO_SIZE }}
            contentFit="cover"
            transition={120}
          />
        ) : (
          <View className="max-w-60 flex-row items-center gap-2 px-3 py-2">
            {isOpening ? <ActivityIndicator size="small" /> : <Icon as={FileText} size={18} className="text-primary" />}
            <Text numberOfLines={1} className="shrink text-[13px] font-medium">
              {name}
            </Text>
          </View>
        )}
      </Pressable>
      {isShown && <PhotoViewer file={file} onOpenOutside={openOutside} onClose={() => setIsShown(false)} />}
    </>
  );
}
