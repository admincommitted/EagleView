import { useId, useState } from 'react';
import { Portal } from '@rn-primitives/portal';
import { Image } from 'expo-image';
import { ExternalLink, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeaderButton } from '@/components/common/ScreenHeader';
import { Text } from '@/components/ui/text';
import { useBackClose } from '@/hooks/useBackClose';
import { fileSource } from '@/services/serverFiles';
import type { ServerFile } from '@/services/serverFiles';

interface PhotoViewerProps {
  file: ServerFile;
  onOpenOutside: () => void;
  onClose: () => void;
}

/** A photo over the whole screen; the phone's own viewer, one tap away, can zoom and share it. */
export function PhotoViewer(props: PhotoViewerProps) {
  const name = useId();
  return (
    <Portal name={name}>
      <PhotoPage {...props} />
    </Portal>
  );
}

function PhotoPage({ file, onOpenOutside, onClose }: PhotoViewerProps) {
  const insets = useSafeAreaInsets();
  const [hasFailed, setHasFailed] = useState(false);
  useBackClose(onClose);

  return (
    <View
      accessibilityViewIsModal
      className="bg-black"
      style={[StyleSheet.absoluteFill, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
    >
      <View className="h-12 flex-row items-center gap-1 px-3">
        <HeaderButton icon={X} label="Close the photo" onPress={onClose} />
        <Text numberOfLines={1} className="flex-1 text-sm text-white">
          {file.name || 'Photo'}
        </Text>
        <HeaderButton icon={ExternalLink} label="Open in the phone's viewer" onPress={onOpenOutside} />
      </View>
      {hasFailed ? (
        <Text className="p-6 text-center text-[13px] text-white">The photo could not be loaded</Text>
      ) : (
        <Image
          source={fileSource(file.url)}
          style={{ flex: 1 }}
          contentFit="contain"
          accessibilityLabel={file.name || 'Photo'}
          onError={() => setHasFailed(true)}
        />
      )}
    </View>
  );
}
