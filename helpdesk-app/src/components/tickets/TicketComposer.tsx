import { useState } from 'react';
import { Paperclip, Send } from 'lucide-react-native';
import { View } from 'react-native';
import { ChosenFiles, FileSources } from '@/components/common/FilesField';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/textarea';
import { useFilePicker } from '@/hooks/useFilePicker';
import type { TicketControl } from '@/hooks/useTicket';

/** Writes on the ticket, with photos and PDFs or without. */
export function TicketComposer({ control }: { control: TicketControl }) {
  const picker = useFilePicker();
  const [text, setText] = useState('');
  const [showSources, setShowSources] = useState(false);
  const isEmpty = !text.trim() && picker.files.length === 0;

  const send = async () => {
    if (!(await control.comment(text, picker.files))) return;
    setText('');
    picker.clear();
    setShowSources(false);
  };

  return (
    <View className="gap-2">
      {showSources && <FileSources picker={picker} />}
      <ChosenFiles picker={picker} />
      <View className="flex-row items-end gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          accessibilityLabel="Add a photo or PDF"
          onPress={() => setShowSources((shown) => !shown)}
        >
          <Icon as={Paperclip} size={18} className="text-muted-foreground" />
        </Button>
        <View className="flex-1">
          <Textarea
            accessibilityLabel="Write a comment"
            placeholder="Write a comment"
            autoCapitalize="characters"
            className="max-h-28 min-h-9 py-1.5"
            value={text}
            onChangeText={setText}
          />
        </View>
        <Button
          size="icon"
          accessibilityLabel="Send the comment"
          isLoading={control.busyWith === 'comment'}
          disabled={isEmpty || control.busyWith !== null}
          onPress={send}
          icon={Send}
        />
      </View>
    </View>
  );
}
