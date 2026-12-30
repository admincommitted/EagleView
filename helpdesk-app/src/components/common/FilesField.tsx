import { Image } from 'expo-image';
import { Camera, FileText, Image as ImageIcon, X } from 'lucide-react-native';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { FilePicker } from '@/hooks/useFilePicker';
import { FormField } from './FormField';

const THUMB_SIZE = 32;

interface FilesFieldProps {
  label: string;
  error?: string;
  picker: FilePicker;
  photosOnly?: boolean;
}

export function FilesField({ label, error, picker, photosOnly }: FilesFieldProps) {
  return (
    <FormField label={label} error={error}>
      <FileSources picker={picker} photosOnly={photosOnly} />
      <ChosenFiles picker={picker} />
    </FormField>
  );
}

/** Where a file can come from: the camera, the photos or a PDF. */
export function FileSources({ picker, photosOnly = false }: { picker: FilePicker; photosOnly?: boolean }) {
  const sources = [
    { title: 'Camera', icon: Camera, onPress: picker.takePhoto },
    { title: 'Photos', icon: ImageIcon, onPress: picker.choosePhotos },
    ...(photosOnly ? [] : [{ title: 'PDF', icon: FileText, onPress: picker.choosePdf }]),
  ];
  return (
    <View className="flex-row gap-2">
      {sources.map((source) => (
        <Button
          key={source.title}
          icon={source.icon}
          variant="secondary"
          size="sm"
          className="flex-1"
          onPress={source.onPress}
        >
          <Text>{source.title}</Text>
        </Button>
      ))}
    </View>
  );
}

/** The files picked so far, each with a cross to leave it out. */
export function ChosenFiles({ picker }: { picker: FilePicker }) {
  return (
    <>
      {picker.files.map((file) => (
        <View key={file.uri} className="flex-row items-center gap-2 rounded-lg border border-border py-1 pl-1.5">
          {file.type.startsWith('image/') ? (
            <Image
              source={{ uri: file.uri }}
              style={{ width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: 6 }}
              accessible={false}
            />
          ) : (
            <View className="size-8 items-center justify-center rounded-md bg-secondary">
              <Icon as={FileText} size={16} className="text-secondary-foreground" />
            </View>
          )}
          <Text numberOfLines={1} className="flex-1 text-[13px]">
            {file.name}
          </Text>
          <Button
            variant="ghost"
            size="icon"
            accessibilityLabel={`Remove ${file.name}`}
            onPress={() => picker.remove(file.uri)}
          >
            <Icon as={X} size={16} className="text-muted-foreground" />
          </Button>
        </View>
      ))}
    </>
  );
}
