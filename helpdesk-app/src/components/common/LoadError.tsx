import { RefreshCw } from 'lucide-react-native';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Notice } from './Notice';

/** In the place of a page that could not be loaded. */
export function LoadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <View className="flex-1 justify-center gap-3 p-6">
      <Notice tone="error">{error}</Notice>
      <Button icon={RefreshCw} onPress={onRetry}>
        <Text>Try again</Text>
      </Button>
    </View>
  );
}
