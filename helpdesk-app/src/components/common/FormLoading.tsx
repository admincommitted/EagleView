import { View } from 'react-native';
import { FormSkeleton } from './FormSkeleton';
import { LoadError } from './LoadError';
import { ScreenHeader } from './ScreenHeader';

interface FormLoadingProps {
  title: string;
  error: string;
  onRetry: () => void;
}

/** In the place of a form until its values have come, or when they could not. */
export function FormLoading({ title, error, onRetry }: FormLoadingProps) {
  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={title} showBack />
      {error ? <LoadError error={error} onRetry={onRetry} /> : <FormSkeleton label={`Opening ${title}`} />}
    </View>
  );
}
