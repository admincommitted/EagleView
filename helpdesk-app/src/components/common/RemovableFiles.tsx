import { useState } from 'react';
import { Trash2, X } from 'lucide-react-native';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { ServerFile } from '@/services/serverFiles';
import { ConfirmDialog } from './ConfirmDialog';
import { FileTile } from './FileTile';

interface ShownFile extends ServerFile {
  /** said below the file, such as its name */
  caption?: string;
}

interface RemovableFilesProps<File extends ShownFile> {
  files: File[];
  mayRemove: (file: File) => boolean;
  isRemoving: boolean;
  onRemove: (file: File) => Promise<unknown>;
}

/** Files side by side, with a cross on the ones that may be taken off. */
export function RemovableFiles<File extends ShownFile>({
  files,
  mayRemove,
  isRemoving,
  onRemove,
}: RemovableFilesProps<File>) {
  const [removing, setRemoving] = useState<File | null>(null);
  const confirmRemoval = async () => {
    if (removing) await onRemove(removing);
    setRemoving(null);
  };

  return (
    <View className="flex-row flex-wrap gap-3">
      {files.map((file) => (
        <View key={file.id}>
          <FileTile file={file} />
          {file.caption && (
            <Text numberOfLines={2} className="max-w-32 pt-1 text-xs text-muted-foreground">
              {file.caption}
            </Text>
          )}
          {mayRemove(file) && (
            <Button
              variant="outline"
              size="icon"
              hitSlop={8}
              className="absolute -right-2 -top-2 h-6 w-6 rounded-full"
              accessibilityLabel={`Remove ${file.name || 'the file'}`}
              onPress={() => setRemoving(file)}
            >
              <Icon as={X} size={14} className="size-3.5 text-destructive" />
            </Button>
          )}
        </View>
      ))}
      <ConfirmDialog
        isOpen={removing !== null}
        title="Remove this file?"
        text={`${removing?.name || 'The file'} can not be brought back.`}
        confirmLabel="Remove"
        confirmIcon={Trash2}
        isBusy={isRemoving}
        onConfirm={confirmRemoval}
        onCancel={() => setRemoving(null)}
      />
    </View>
  );
}
